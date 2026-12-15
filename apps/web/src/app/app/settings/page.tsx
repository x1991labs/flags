'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, Select, Skeleton, useToast } from '@x1991/ui';
import { apiFetch, apiGet, peekApi } from '@/lib/client-api';
import { Q } from '@/lib/workspace-queries';
import { useWorkspace } from '../workspace-shell';
import { ApiTokensSection } from './api-tokens';

interface UsageSummary {
  month: string;
  evaluations: number;
}

interface MemberItem {
  userId: string;
  email: string;
  name: string;
  providerRole: string;
  overrideRole: string | null;
  effectiveRole: 'admin' | 'member' | 'viewer';
}

export default function SettingsPage() {
  const { auth } = useWorkspace();
  const toast = useToast();

  const org = auth.org?.slug;
  const [usage, setUsage] = useState<UsageSummary | null>(() => (org ? (peekApi<UsageSummary>(Q.usage(org)) ?? null) : null));
  const [members, setMembers] = useState<MemberItem[]>(
    () => (org ? peekApi<{ members: MemberItem[] }>(Q.members(org))?.members : undefined) ?? [],
  );

  const orgSlug = auth.org?.slug;

  const load = useCallback(async () => {
    if (!orgSlug) return;
    const [u, m] = await Promise.all([
      apiGet<UsageSummary>(Q.usage(orgSlug)),
      apiGet<{ members: MemberItem[] }>(Q.members(orgSlug)),
    ]);
    setUsage(u);
    setMembers(m.members);
  }, [orgSlug]);

  useEffect(() => {
    void load().catch((e) => toast(e instanceof Error ? e.message : 'Failed to load settings', 'bad'));
  }, [load, toast]);

  const changeMemberRole = async (userId: string, role: string) => {
    if (!orgSlug) return;
    try {
      await apiFetch(`/api/orgs/${orgSlug}/members/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: role === '' ? null : role }),
      });
      toast('Member role updated');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Role update failed', 'bad');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-fg">Settings</h1>
        <p className="text-sm text-fg-2">Evaluations this month, workspace members and API tokens.</p>
      </div>

      {!usage ? (
        <div className="space-y-4">
          <Card className="p-5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="mt-3 h-2 w-full" />
          </Card>
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-5">
              <Skeleton className="h-28 w-full" />
            </Card>
            <Card className="p-5">
              <Skeleton className="h-28 w-full" />
            </Card>
            <Card className="p-5">
              <Skeleton className="h-28 w-full" />
            </Card>
          </div>
        </div>
      ) : (
        <>
          <Card className="space-y-2 p-5">
            <h2 className="text-base font-medium text-fg">Evaluations this month</h2>
            <p className="text-2xl tabular">{usage.evaluations.toLocaleString()}</p>
            <p className="text-sm text-fg-2">
              Every feature is free, forever* (*as long as startup grants cover hosting, at least two years). To make forever last longer,{' '}
              <a className="underline underline-offset-2" href="https://buy.stripe.com/dRm7sN3IK3NOfJUgTPgIo01" target="_blank" rel="noopener noreferrer">leave a one-time tip</a>.
            </p>
          </Card>

          {/* Members */}
          <Card className="overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-base font-medium text-fg">Workspace members</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface text-2xs font-medium text-fg-3">
                    <th className="px-4 py-2">Member</th>
                    <th className="px-4 py-2">{auth.mode === 'clerk' ? 'Clerk role' : 'Base role'}</th>
                    <th className="px-4 py-2">x1991 Flags role</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.userId} className="border-b border-line last:border-b-0">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-fg">{m.name || m.email}</div>
                        <div className="text-xs text-fg-3">{m.email}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-fg-2">{m.providerRole}</td>
                      <td className="px-4 py-2.5">
                        <Select
                          className="w-36"
                          disabled={auth.role !== 'admin'}
                          value={m.overrideRole ?? ''}
                          onChange={(e) => changeMemberRole(m.userId, e.target.value)}
                        >
                          <option value="">Default ({m.effectiveRole})</option>
                          <option value="admin">Admin</option>
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                        </Select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {orgSlug ? <ApiTokensSection org={orgSlug} role={auth.role} userId={auth.user.id} /> : null}
    </div>
  );
}
