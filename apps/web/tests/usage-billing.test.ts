import { createHmac } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as checkout } from '../src/app/api/orgs/[org]/billing/checkout/route.ts';
import { GET as listProjects } from '../src/app/api/orgs/[org]/projects/route.ts';
import { GET as usageRoute } from '../src/app/api/orgs/[org]/usage/route.ts';
import { POST as stripeWebhook } from '../src/app/api/stripe/webhook/route.ts';
import { setStripeApiForTests, type BillingApi, type MeterEventInput } from '../src/server/adapters/billing/index.ts';
import { createStripeApi } from '../src/server/adapters/billing/stripe.ts';
import { closeDb, exec, one, query } from '../src/server/db.ts';
import { getPlanDefinitions } from '../src/server/entitlements.ts';
import { billingPeriod, lastClosedDay, overageCents, reportUsageToStripe } from '../src/server/usage-billing.ts';
import { authedRequest, cookieForIdentity, ctx, resetDatabase } from './helpers.ts';

const ORG = 'org_dev_acme';
const admin = () => cookieForIdentity('admin');
const STRIPE_ENV = ['BILLING_PROVIDER', 'STRIPE_SECRET_KEY', 'STRIPE_PRICE_TEAM', 'STRIPE_PRICE_TEAM_EVALUATIONS', 'STRIPE_WEBHOOK_SECRET'];
const saved: Record<string, string | undefined> = {};

beforeEach(async () => {
  for (const k of STRIPE_ENV) saved[k] = process.env[k];
  await resetDatabase();
  // Creates the Acme workspace and its default project.
  await listProjects(authedRequest('http://localhost/api/orgs/acme/projects', admin()), ctx({ org: 'acme' }));
});

afterEach(() => {
  for (const k of STRIPE_ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  setStripeApiForTests(null);
});

afterAll(closeDb);

async function addEvaluations(day: string, count: number, flag = 'new-onboarding') {
  const env = await one<{ id: string }>(`SELECT id FROM toggle.environments WHERE key = 'production' LIMIT 1`);
  await exec(
    `INSERT INTO toggle.evaluation_rollups (org_id, environment_id, flag_key, variation_key, bucket_date, eval_count)
     VALUES ($1, $2, $3, 'on', $4, $5)
     ON CONFLICT (environment_id, flag_key, variation_key, bucket_date) DO UPDATE SET eval_count = toggle.evaluation_rollups.eval_count + EXCLUDED.eval_count`,
    [ORG, env.id, flag, day, count],
  );
}

function stripeEnv() {
  process.env.BILLING_PROVIDER = 'stripe';
  process.env.STRIPE_SECRET_KEY = 'sk_test_usage';
  process.env.STRIPE_PRICE_TEAM = 'price_team_seats';
  process.env.STRIPE_PRICE_TEAM_EVALUATIONS = 'price_team_evals';
}

function fakeStripe(opts: { fail?: boolean } = {}) {
  const events: MeterEventInput[] = [];
  const api: BillingApi = {
    createCustomer: async () => ({ id: 'cus_fake' }),
    createCheckoutSession: async () => ({ id: 'cs_fake', url: 'https://checkout.example/cs_fake' }),
    createPortalSession: async () => ({ id: 'bps_fake', url: 'https://portal.example' }),
    retrieveSubscription: async () => {
      throw new Error('not used');
    },
    createMeterEvent: async (e) => {
      if (opts.fail) throw new Error('stripe down');
      events.push(e);
      return { identifier: e.identifier };
    },
  };
  setStripeApiForTests(api);
  return events;
}

async function stripeTeamWorkspace() {
  const now = Date.now();
  await exec(
    `INSERT INTO x1991.subscriptions (org_id, product, plan, status, seats, provider, provider_subscription_id, current_period_end, created_at, updated_at)
     VALUES ($1, 'toggle', 'team', 'active', 3, 'stripe', 'sub_1', $2, $3, $3)
     ON CONFLICT (org_id, product) DO UPDATE SET plan = 'team', status = 'active', provider = 'stripe'`,
    [ORG, now + 20 * 86_400_000, now],
  );
  await exec(
    `INSERT INTO x1991.billing_customers (org_id, provider, provider_customer_id, created_at) VALUES ($1, 'stripe', 'cus_acme', $2)`,
    [ORG, now],
  );
}

const at = (iso: string) => Date.parse(iso);

describe('usage billing: plans and maths', () => {
  it('makes every stored plan free without quotas, feature locks or overages', () => {
    for (const plan of Object.values(getPlanDefinitions())) {
      expect(plan.id).toBe('free');
      expect(plan.priceMonthlyCents).toBe(0);
      expect(plan.perSeat).toBe(false);
      expect(plan.overage).toBeNull();
      expect(Object.values(plan.capabilities).every(Boolean)).toBe(true);
      expect(Object.values(plan.limits).every((v) => v === null)).toBe(true);
    }
  });

  it('prices extra evaluations per million', () => {
    expect(overageCents(500_000, 200)).toBe(100);
    expect(overageCents(1_000_000, 200)).toBe(200);
    expect(overageCents(0, 200)).toBe(0);
    expect(overageCents(-5, 200)).toBe(0);
  });

  it('works out the billing period from the period end, clamping the day like Stripe', () => {
    const now = at('2026-03-20T00:00:00Z');
    expect(billingPeriod(at('2026-03-31T10:00:00Z'), now)).toEqual({
      start: at('2026-02-28T10:00:00Z'),
      end: at('2026-03-31T10:00:00Z'),
    });
    // No period end yet: the calendar month.
    expect(billingPeriod(null, now)).toEqual({ start: at('2026-03-01T00:00:00Z'), end: at('2026-04-01T00:00:00Z') });
  });

  it('reports a day only once it has been closed for two hours', () => {
    expect(lastClosedDay(at('2026-12-07T01:00:00Z'))).toBe('2026-12-05');
    expect(lastClosedDay(at('2026-12-07T02:00:00Z'))).toBe('2026-12-06');
  });
});

describe('usage billing: what Settings shows', () => {
  it('shows all evaluations without warnings or charges, including for historical plans', async () => {
    await stripeTeamWorkspace();
    await addEvaluations(new Date().toISOString().slice(0, 10), 5_500_000);
    const res = await usageRoute(authedRequest('http://localhost/api/orgs/acme/usage', admin()), ctx({ org: 'acme' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ evaluations: 5_500_000, limit: null, softExceeded: false, billing: null });
  });
});

describe('usage billing: reporting to Stripe', () => {
  it('does nothing when usage billing is not configured', async () => {
    process.env.BILLING_PROVIDER = 'local';
    expect(await reportUsageToStripe()).toMatchObject({ skipped: 'not_configured', events: 0 });
  });

  it('never sends metering events for an active legacy subscription, even with Stripe credentials', async () => {
    stripeEnv();
    const events = fakeStripe();
    await stripeTeamWorkspace();
    await addEvaluations('2026-12-05', 9_000_000);
    expect(await reportUsageToStripe(at('2026-12-06T03:00:00Z'))).toMatchObject({ skipped: 'not_configured', events: 0 });
    expect(events).toEqual([]);
  });

  it('skips workspaces that are not on a paid Stripe Team plan', async () => {
    stripeEnv();
    const events = fakeStripe();
    await stripeTeamWorkspace();
    await exec(`UPDATE x1991.subscriptions SET status = 'canceled' WHERE org_id = $1`, [ORG]);
    await addEvaluations('2026-12-05', 900);
    expect(await reportUsageToStripe(at('2026-12-06T03:00:00Z'))).toMatchObject({ days: 0, events: 0 });
    expect(events).toEqual([]);
  });
});

describe('usage billing: Stripe requests', () => {
  function capture() {
    const calls: Array<{ url: string; body: URLSearchParams; headers: Headers }> = [];
    const api = createStripeApi('sk_test_capture', async (url, init) => {
      calls.push({ url, body: new URLSearchParams(String(init.body ?? '')), headers: new Headers(init.headers) });
      return new Response(JSON.stringify({ id: 'x', url: 'https://checkout.stripe.com/x', identifier: 'i' }), { status: 200 });
    });
    return { api, calls };
  }

  it('adds the metered price as a second line item without a quantity', async () => {
    const { api, calls } = capture();
    await api.createCheckoutSession({
      customer: 'cus_1',
      price: 'price_team_seats',
      quantity: 3,
      meteredPrice: 'price_team_evals',
      orgId: ORG,
      product: 'toggle',
      successUrl: 'https://flags.x1991.app/ok',
      cancelUrl: 'https://flags.x1991.app/no',
    });
    const body = calls[0]!.body;
    expect(body.get('line_items[0][price]')).toBe('price_team_seats');
    expect(body.get('line_items[0][quantity]')).toBe('3');
    expect(body.get('line_items[1][price]')).toBe('price_team_evals');
    expect(body.has('line_items[1][quantity]')).toBe(false);
  });

  it('sends meter events with the customer, a whole value and an idempotency key', async () => {
    const { api, calls } = capture();
    await api.createMeterEvent({ eventName: 'toggle_evaluations', customer: 'cus_1', value: 42.9, identifier: 'toggle-o-2026-12-05', timestamp: 1_765_000_000 });
    const call = calls[0]!;
    expect(call.url).toMatch(/\/v1\/billing\/meter_events$/);
    expect(Object.fromEntries(call.body)).toEqual({
      event_name: 'toggle_evaluations',
      'payload[stripe_customer_id]': 'cus_1',
      'payload[value]': '42',
      identifier: 'toggle-o-2026-12-05',
      timestamp: '1765000000',
    });
    expect(call.headers.get('idempotency-key')).toBe('toggle-o-2026-12-05');
  });

  it('rejects legacy subscription checkout even with credentials', async () => {
    stripeEnv();
    const res = await checkout(
      authedRequest('http://localhost/api/orgs/acme/billing/checkout', admin(), { method: 'POST', body: JSON.stringify({ plan: 'team' }) }),
      ctx({ org: 'acme' }),
    );
    expect(res.status).toBe(503);
  });

  it('reads the plan and seats from the seat item when the metered item comes first', async () => {
    stripeEnv();
    const secret = 'whsec_usage';
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    const payload = JSON.stringify({
      id: 'evt_usage_1',
      type: 'customer.subscription.updated',
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      data: {
        object: {
          id: 'sub_1',
          customer: 'cus_acme',
          status: 'active',
          current_period_end: Math.floor(Date.now() / 1000) + 86_400,
          cancel_at_period_end: false,
          items: { data: [{ price: { id: 'price_team_evals' } }, { quantity: 4, price: { id: 'price_team_seats' } }] },
          metadata: { org_id: ORG, product: 'toggle' },
        },
      },
    });
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
    const res = await stripeWebhook(
      new Request('http://localhost/api/stripe/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': `t=${ts},v1=${sig}`, 'content-type': 'application/json' },
        body: payload,
      }),
      ctx({}),
    );
    expect(res.status).toBe(200);
    const sub = await one<{ plan: string; seats: number }>(
      `SELECT plan, seats FROM x1991.subscriptions WHERE org_id = $1 AND product = 'toggle'`,
      [ORG],
    );
    expect(sub).toEqual({ plan: 'team', seats: 4 });
  });
});
