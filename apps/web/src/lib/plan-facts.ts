/**
 * Plan numbers as words, for marketing copy and structured data. Everything here
 * is derived from the plan definitions in server/entitlements.ts so prices and
 * limits are written down in exactly one place.
 */
import { getPlanDefinitions, type PlanDefinition, type PlanId } from '@/server/entitlements';

/** `0` -> `$0`, `999` -> `$9.99`, `200` -> `$2`. */
export function formatUsd(cents: number): string {
  if (cents % 100 === 0) return `$${cents / 100}`;
  return `$${(cents / 100).toFixed(2)}`;
}

/** Decimal price for schema.org offers: `999` -> `9.99`, `0` -> `0.00`. */
export function offerPrice(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** `100000` -> `100,000`, `1000000` -> `1 million`, `5000000` -> `5 million`. */
export function formatCount(n: number): string {
  if (n >= 1_000_000 && n % 1_000_000 === 0) return `${n / 1_000_000} million`;
  return n.toLocaleString('en-US');
}

export interface PlanFacts {
  plans: Record<PlanId, PlanDefinition>;
  free: PlanDefinition;
  pro: PlanDefinition;
  team: PlanDefinition;
  /** One sentence on the price of each plan. */
  priceSentence: string;
  /** The same without the Team overage rate, short enough for a meta description. */
  shortPriceSentence: string;
  /** What the free plan includes, in words. */
  freePlanLimits: string;
  /** Audit log retention per plan, in words. */
  auditRetention: string;
}

export function planFacts(): PlanFacts {
  const plans = getPlanDefinitions();
  return {
    plans, ...plans,
    priceSentence: 'Every feature is free, forever*. *As long as startup grants cover hosting, which should be at least two years.',
    shortPriceSentence: 'Feature flags, free forever*: unlimited projects, flags, teammates and evaluations. *For as long as startup grants last, at least two years.',
    freePlanLimits: 'unlimited projects, environments, flags, teammates and evaluations',
    auditRetention: 'No plan-based expiry',
  };
}
