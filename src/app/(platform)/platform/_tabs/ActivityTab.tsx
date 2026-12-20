'use client';

// Activity tab — platform-wide audit feed.
//
// Extracted verbatim from the 3,197-line platform/page.tsx (audit H-03).
// Component bodies, props and rendered markup are unchanged.
import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Activity } from 'lucide-react';
import { EmptyState, FormField, SelectInput } from '@/components/ui';
import { api } from '@/lib/api';
import { useCommandCenterRefresh } from '@/contexts/command-center-refresh';
import type { Organization, ActivityEntry } from '@/lib/api';
import { fmtWhen } from '../_shared/format';
import { Center, ErrorState } from '../_shared/ui';
import { errorMessage } from '@/lib/forms/errors';

export function prettifyAction(action: string): string {
  const s = action.replace(/[._]/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const ACTION_LABELS: Record<string, string> = {
  organization_created: 'Studio created',
  organization_suspended: 'Studio suspended',
  organization_reactivated: 'Studio reactivated',
  subscription_activated: 'Subscription activated',
  subscription_plan_changed: 'Plan changed',
  user_created: 'Account created',
  user_deactivated: 'Account deactivated',
  password_reset: 'Password reset',
};
export function activityLabel(a: ActivityEntry): string {
  return ACTION_LABELS[a.action] || prettifyAction(a.action);
}

export const ACTIVITY_TONE: Record<string, string> = {
  user_impersonated: 'var(--brand)', user_deactivated: 'var(--red-500)', user_deleted: 'var(--red-500)',
  org_updated: 'var(--amber-500)', org_created: 'var(--emerald-500)', user_created: 'var(--emerald-500)',
  user_activated: 'var(--emerald-500)', user_password_reset: 'var(--amber-500)', user_updated: 'var(--amber-500)',
};

export function ActivityTab() {
  const [rows, setRows] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [orgFilter, setOrgFilter] = useState('');

  useEffect(() => { api.superAdmin.listOrgs().then((r) => setOrgs(r.data ?? [])).catch(() => {}); }, []);

  const load = useCallback(() => {
    setLoading(true); setError('');
    api.superAdmin.listActivity({ org_id: orgFilter || undefined, limit: 80 })
      .then((r) => setRows(r.data ?? []))
      .catch((e) => setError(errorMessage(e, 'Failed to load activity')))
      .finally(() => setLoading(false));
  }, [orgFilter]);
  useEffect(() => { load(); }, [load]);
  useCommandCenterRefresh(load);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FormField label="Filter by studio" labelHidden className="min-w-0 flex-1">
          <SelectInput value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)}
            className="min-h-[44px] text-[12.5px]"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
            <option value="">All studios</option>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </SelectInput>
        </FormField>
        <button onClick={load} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[10px] transition hover:bg-black/5"
          style={{ border: '1px solid var(--border)', color: 'var(--text-muted)' }} title="Refresh"><RefreshCw size={14} /></button>
      </div>

      {loading && <Center><Loader2 size={26} className="animate-spin" style={{ color: 'var(--brand)' }} /></Center>}
      {error && !loading && <ErrorState error={error} onRetry={load} />}
      {!loading && !error && rows.length === 0 && (
        <EmptyState icon={<Activity size={20} />} title="No activity" description="Nothing has been logged for this filter yet." />
      )}
      {!loading && !error && rows.length > 0 && (
        <div className="overflow-hidden rounded-[16px]" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          {rows.map((a, i) => (
            <div key={String(a.id)} className="flex items-center gap-3 px-4 py-2.5" style={i ? { borderTop: '1px solid var(--border)' } : undefined}>
              <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: ACTIVITY_TONE[a.action] || 'var(--gray-400)' }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-[650]" style={{ color: 'var(--text-primary)' }}>
                  <span className="font-[750]">{activityLabel(a)}</span>
                  {a.entity_type ? <span style={{ color: 'var(--text-muted)' }}> · {a.entity_type}</span> : null}
                </p>
                <p className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {a.user_name || 'system'}{a.organization_name ? ` · ${a.organization_name}` : ''}
                </p>
              </div>
              <span className="flex-shrink-0 text-[12px] tabular-nums" style={{ color: 'var(--text-disabled)' }}>{fmtWhen(a.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────── SHARED UI */
// ── Coupons ───────────────────────────────────────────────────────────────────
// Operator surface for the discount catalogue. A redeemed coupon can be
// deactivated but never deleted — it is part of the billing record — so the UI
// offers Deactivate for used coupons and Delete only for unused ones.
// Quick-start presets for the create-coupon form below. Each just seeds the
// SAME form with sensible defaults for a common promo shape — there is no
// separate "template" concept on the backend (coupons don't have a category
// column), so this is pure UX sugar around the one real creation endpoint,
// not a new feature pretending to exist. "Founder" pricing is deliberately
// NOT a template here: it's a distinct locked-price status on the org itself
// (Studios > Support access / Grant founder), not a discount coupon, and
// listing it here would conflate two different systems.
