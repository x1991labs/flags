import { HttpError } from './errors.ts';

export type PlanId = 'free' | 'pro' | 'team';
export type Role = 'admin' | 'member' | 'viewer';

export type Capability =
  | 'segments'
  | 'protected_environments'
  | 'team_members'
  | 'custom_roles'
  | 'prod_notifications'
  | 'change_approvals';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  priceMonthlyCents: number;
  perSeat: boolean;
  proposed?: boolean;
  limits: {
    projects: number | null;
    environmentsPerProject: number | null;
    activeFlags: number | null;
    monthlyEvaluations: number | null;
    auditRetentionDays: number | null;
  };
  capabilities: Record<Capability, boolean>;
  /**
   * Usage billing: evaluations above `includedEvaluations` in a billing period cost
   * `centsPerMillion` per million. Null: the evaluation limit is soft and nothing extra is billed.
   */
  overage: { includedEvaluations: number; centsPerMillion: number } | null;
}

export function getPlanDefinitions(): Record<PlanId, PlanDefinition> {
  // Old IDs may still be stored in a workspace or supplied by an older client.
  const unrestricted = (): PlanDefinition => ({
    id: 'free', name: 'Free', priceMonthlyCents: 0, perSeat: false, overage: null,
    limits: {
      projects: null, environmentsPerProject: null, activeFlags: null,
      monthlyEvaluations: null, auditRetentionDays: null,
    },
    capabilities: {
      segments: true, protected_environments: true, team_members: true,
      custom_roles: true, prod_notifications: true, change_approvals: true,
    },
  });
  return { free: unrestricted(), pro: unrestricted(), team: unrestricted() };
}

export function normalizePlan(_raw: string | null | undefined): PlanId {
  return 'free';
}

export function getPlan(plan: string | null | undefined): PlanDefinition {
  return getPlanDefinitions()[normalizePlan(plan)];
}

export function hasCapability(plan: string | null | undefined, capability: Capability): boolean {
  return getPlan(plan).capabilities[capability];
}

export function requireCapability(plan: string | null | undefined, capability: Capability, message?: string): void {
  if (!hasCapability(plan, capability)) {
    throw new HttpError(
      403,
      'feature_unavailable',
      message ?? `This capability (${capability}) is unavailable`,
      { capability },
    );
  }
}

export function defaultRoleFor(providerRole: string | null | undefined): Role {
  if (!providerRole) return 'member';
  const normalized = providerRole.toLowerCase();
  if (normalized === 'org:admin' || normalized === 'admin') return 'admin';
  if (normalized === 'org:viewer' || normalized === 'viewer') return 'viewer';
  return 'member';
}
