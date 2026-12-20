'use client';

// Feature Manager — the Control Centre's switchboard for what the product does.
//
// Three levels, and the UI's job is to make it obvious which one is in play:
//
//   Global      the kill switch. One flip, every studio, no exceptions.
//   Plan        which tiers include the feature (only when it is plan-gated).
//   Per-studio  an override, set from the studio row in Studios.
//
// Everything here reaches live studios, so every destructive flip confirms and
// says how many studios already override the feature — the number that turns
// "switch off the AI Suite" from an abstraction into a decision.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  ToggleLeft, ToggleRight, Lock, Loader2, AlertTriangle, ChevronDown,
  Users, ShieldCheck, Info,
} from 'lucide-react';
import { SearchField } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useCommandCenterRefresh } from '@/contexts/command-center-refresh';
import type { FeatureCatalogue, PlatformFeature, FeatureOverrideRow } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';

const cardStyle = { background: 'var(--bg-card)', border: '1px solid var(--border)' } as const;

const CATEGORY_LABEL: Record<string, string> = {
  core: 'Core', operations: 'Operations', training: 'Training', business: 'Business',
  engagement: 'Engagement', ai: 'AI', administration: 'Administration', general: 'General',
};

function Switch({ on, disabled, busy, onClick, label }: {
  on: boolean; disabled?: boolean; busy?: boolean; onClick: () => void; label: string;
}) {
  return (
    <button
      type="button"
      role="switch" aria-checked={on} aria-label={label} aria-busy={busy || undefined}
      disabled={disabled || busy} onClick={onClick}
      className="flex shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-40"
      style={{
        color: on ? 'var(--success-text)' : 'var(--text-muted)',
        minHeight: 44, minWidth: 44,
        opacity: busy ? 1 : undefined,
      }}
    >
      {busy
        ? <Loader2 size={18} className="animate-spin" style={{ color: 'var(--brand)' }} />
        : on ? <ToggleRight size={30} /> : <ToggleLeft size={30} />}
    </button>
  );
}

function isExpired(iso: string | null) {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return !isNaN(t) && t <= Date.now();
}

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* ── One feature row ─────────────────────────────────────────────────────── */
function FeatureRow({ feature, plans, planRow, onChanged }: {
  feature: PlatformFeature;
  plans: FeatureCatalogue['plans'];
  planRow: Record<string, boolean>;
  onChanged: () => Promise<unknown> | void;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [overrides, setOverrides] = useState<FeatureOverrideRow[] | null>(null);

  const core = feature.is_core;

  useEffect(() => {
    if (!open) return;
    if (!feature.override_count) { setOverrides([]); return; }
    let alive = true;
    api.superAdmin.featureOverrides(feature.key)
      .then((r) => { if (alive) setOverrides(r.data); })
      .catch(() => { if (alive) setOverrides([]); });
    return () => { alive = false; };
  }, [open, feature]);

  const patch = async (body: Parameters<typeof api.superAdmin.updateFeature>[1], confirmMsg?: string) => {
    if (busy) return;
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setBusy(true);
    try {
      await api.superAdmin.updateFeature(feature.key, body);
      await onChanged();
    } catch (e) { toast.error(errorMessage(e, 'Could not update the feature')); }
    finally { setBusy(false); }
  };

  const togglePlan = async (code: string) => {
    if (busy) return;
    const next = { ...planRow, [code]: !(planRow[code] ?? true) };
    setBusy(true);
    try {
      await api.superAdmin.setFeaturePlans(feature.key, next);
      await onChanged();
    } catch (e) { toast.error(errorMessage(e, 'Could not update the plan matrix')); }
    finally { setBusy(false); }
  };

  // The sentence an operator needs before flipping the global switch: not
  // "are you sure" but "here is what you are about to reach".
  // disabled_count counts overrides that already exclude the feature, so only
  // the remainder actually lose access when the global switch is turned off.
  const disabledOverrides = feature.disabled_count;
  const grantedOverrides = feature.override_count - disabledOverrides;
  const killConfirm = feature.global_enabled
    ? `Switch off ${feature.name} for EVERY studio?\n\n`
      + `This overrides plans and per-studio settings. `
      + (grantedOverrides
        ? `${grantedOverrides} studio${grantedOverrides === 1 ? '' : 's'} currently ${grantedOverrides === 1 ? 'has' : 'have'} it granted by override and will lose it.`
        : 'No studio has it granted by override.')
      + (disabledOverrides
        ? ` ${disabledOverrides} studio${disabledOverrides === 1 ? '' : 's'} already exclude${disabledOverrides === 1 ? 's' : ''} it.`
        : '')
    : undefined;

  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="flex min-h-[64px] items-center gap-3 px-3 py-2.5 sm:px-4">
        <button
          onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[13px] font-[750]" style={{ color: 'var(--text-primary)' }}>{feature.name}</span>
              {core && (
                <span className="flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[12px] font-[700]"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                  <Lock size={9} /> Core
                </span>
              )}
              {feature.is_plan_gated && (
                <span className="rounded-[6px] px-1.5 py-0.5 text-[12px] font-[700]"
                  style={{ background: 'rgb(var(--rgb-brand) / 0.12)', color: 'var(--brand)' }}>
                  Plan-gated
                </span>
              )}
              {!feature.global_enabled && (
                <span className="rounded-[6px] px-1.5 py-0.5 text-[12px] font-[750]"
                  style={{ background: 'rgb(var(--rgb-red-500) / 0.12)', color: 'var(--danger-text)' }}>
                  Off everywhere
                </span>
              )}
              {feature.override_count > 0 && (
                // A badge, not part of the description: this is the number that
                // says how much a global flip is about to disturb, and on a
                // phone the truncating description was cutting it off.
                <span className="flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[12px] font-[700]"
                  style={{ background: 'rgb(var(--rgb-amber-500) / 0.14)', color: 'var(--amber-700)' }}>
                  <Users size={9} aria-hidden /> {feature.override_count} studio{feature.override_count === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <p className="mt-0.5 line-clamp-2 text-[12px] sm:truncate" style={{ color: 'var(--text-muted)' }}>
              {feature.description}
            </p>
          </div>
          <ChevronDown size={15} className="shrink-0 transition-transform"
            style={{ color: 'var(--text-muted)', transform: open ? 'rotate(180deg)' : 'none' }} />
        </button>

        {core ? (
          <span
            className="flex shrink-0 items-center justify-center rounded-full"
            style={{ minHeight: 44, minWidth: 44, color: 'var(--text-muted)' }}
            title="Core features are always on"
          >
            <Lock size={16} aria-hidden />
            <span className="sr-only">Always on</span>
          </span>
        ) : (
          <Switch
            on={feature.global_enabled} busy={busy}
            label={`${feature.name} available platform-wide`}
            onClick={() => patch({ global_enabled: !feature.global_enabled }, killConfirm)}
          />
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <m.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }} className="overflow-hidden"
          >
            <div className="space-y-3.5 px-3 pb-4 sm:px-4">
              {feature.description && (
                <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {feature.description}
                </p>
              )}
              {core ? (
                <p className="flex items-start gap-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  <Info size={12} className="mt-0.5 shrink-0" />
                  Core to the product. Included in every plan and cannot be switched off — a studio
                  without it would have nothing to use.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
                      <input
                        type="checkbox" checked={feature.is_plan_gated} disabled={busy} className="h-4 w-4"
                        onChange={() => patch({ is_plan_gated: !feature.is_plan_gated })}
                      />
                      <span className="text-[12px] font-[650]" style={{ color: 'var(--text-secondary)' }}>
                        Restrict to plans
                      </span>
                    </label>
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
                      <input
                        type="checkbox" checked={feature.default_enabled} disabled={busy} className="h-4 w-4"
                        onChange={() => patch({ default_enabled: !feature.default_enabled })}
                      />
                      <span className="text-[12px] font-[650]" style={{ color: 'var(--text-secondary)' }}>
                        On by default
                      </span>
                    </label>
                  </div>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    “On by default” is the fallback when no plan or studio override applies.
                  </p>

                  <div>
                    <h4 className="mb-1.5 text-[12px] font-[750] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                      Included in plan
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {plans.map((p) => {
                        const on = planRow[p.code] ?? true;
                        return (
                          <button
                            key={p.code} disabled={busy || !feature.is_plan_gated}
                            onClick={() => togglePlan(p.code)}
                            aria-pressed={on}
                            className="min-h-[44px] rounded-[9px] px-2.5 text-[12px] font-[700] transition disabled:opacity-45"
                            style={on
                              ? { background: 'rgb(var(--rgb-emerald-500) / 0.12)', color: 'var(--success-text)', border: '1px solid rgb(var(--rgb-emerald-500) / 0.25)' }
                              : { background: 'var(--bg-subtle)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                          >
                            {p.name}
                          </button>
                        );
                      })}
                    </div>
                    {!feature.is_plan_gated && (
                      // Without this the greyed-out row reads as broken rather
                      // than inactive-by-design.
                      <p className="mt-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        The plan matrix applies only when the feature is restricted to plans.
                      </p>
                    )}
                  </div>
                </>
              )}

              {feature.override_count > 0 && (
                <div>
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-[750] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                    <Users size={11} aria-hidden /> Studios overriding this
                  </h4>
                  {overrides === null && (
                    <Loader2 size={14} className="animate-spin" style={{ color: 'var(--brand)' }} />
                  )}
                  {overrides?.map((o) => {
                    const expired = isExpired(o.expires_at);
                    return (
                      <div key={o.organization_id} className="flex items-start justify-between gap-3 py-1.5 text-[12px]"
                        style={{ borderTop: '1px solid var(--border)' }}>
                        <div className="min-w-0">
                          <p className="truncate font-[650]" style={{ color: 'var(--text-secondary)' }}>{o.organization_name}</p>
                          {o.reason && <p className="break-words" style={{ color: 'var(--text-muted)' }}>{o.reason}</p>}
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="font-[700]" style={{
                            color: expired ? 'var(--text-muted)'
                              : o.enabled ? 'var(--success-text)' : 'var(--danger-text)',
                          }}>
                            {expired ? 'Expired' : o.enabled ? 'Granted' : 'Removed'}
                          </span>
                          {o.expires_at && (
                            <p style={{ color: 'var(--text-muted)' }}>
                              {expired ? 'expired ' : 'until '}{fmtDate(o.expires_at)}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Panel ───────────────────────────────────────────────────────────────── */
export default function FeatureManager() {
  const [cat, setCat] = useState<FeatureCatalogue | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  const load = useCallback(() => {
    setError('');
    return api.superAdmin.features()
      .then((r) => setCat(r.data))
      .catch((e: unknown) => setError(errorMessage(e, 'Could not load the feature catalogue.')))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);
  useCommandCenterRefresh(load);

  const grouped = useMemo(() => {
    if (!cat) return [];
    const needle = q.trim().toLowerCase();
    const rows = needle
      ? cat.features.filter((f) => {
        const category = CATEGORY_LABEL[f.category] ?? f.category;
        return f.name.toLowerCase().includes(needle)
          || f.key.includes(needle)
          || (f.description ?? '').toLowerCase().includes(needle)
          || category.toLowerCase().includes(needle)
          || f.category.toLowerCase().includes(needle);
      })
      : cat.features;
    const by = new Map<string, PlatformFeature[]>();
    for (const f of rows) {
      if (!by.has(f.category)) by.set(f.category, []);
      by.get(f.category)!.push(f);
    }
    return [...by.entries()];
  }, [cat, q]);

  const offCount = cat?.features.filter((f) => !f.global_enabled).length ?? 0;

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-2.5 py-16">
        <Loader2 size={22} className="animate-spin" style={{ color: 'var(--brand)' }} />
        <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>Loading features…</p>
      </div>
    );
  }

  if (error && !cat) {
    return (
      <div className="flex flex-col items-center gap-2.5 py-16 text-center">
        <AlertTriangle size={22} style={{ color: 'var(--danger-text)' }} />
        <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>{error}</p>
        <button onClick={load} className="mt-1 text-[12px] font-[700]" style={{ color: 'var(--brand)' }}>Try again</button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-[12px]"
          style={{ background: 'rgb(var(--rgb-red-500) / 0.10)', color: 'var(--danger-text)' }}>
          <span className="flex items-start gap-1.5">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            {error}
          </span>
          <button onClick={load} className="shrink-0 font-[700] underline">Try again</button>
        </div>
      )}
      <div className="rounded-[14px] p-3.5" style={cardStyle}>
        <p className="flex items-start gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
          <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--brand)' }} />
          <span>
            The master switch is <strong>global</strong> — it beats plans and per-studio overrides alike,
            so it is the lever for pulling a misbehaving feature without a deploy. Per-studio
            exceptions are set from the studio itself, under <strong>Studios</strong>.
          </span>
        </p>
        {offCount > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-[12px] font-[650]" style={{ color: 'var(--amber-700)' }}>
            <AlertTriangle size={12} />
            {offCount} feature{offCount === 1 ? ' is' : 's are'} currently off platform-wide.
          </p>
        )}
      </div>

      <div className="sm:max-w-xs">
        <SearchField
          label="Search features"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="rounded-[11px] text-[12.5px]"
        />
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {q.trim() ? `${grouped.reduce((n, [, rows]) => n + rows.length, 0)} features match` : ''}
      </p>

      {grouped.length === 0 && (
        <p className="py-10 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
          No feature matches “{q}”.
        </p>
      )}

      {grouped.map(([category, rows]) => (
        <div key={category}>
          <h3 className="mb-1.5 text-[12px] font-[750] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
            {CATEGORY_LABEL[category] ?? category}
          </h3>
          <div className="overflow-hidden rounded-[16px]" style={cardStyle}>
            {rows.map((f) => (
              <FeatureRow
                key={f.key} feature={f}
                plans={cat!.plans}
                // plan_matrix arrives keyed plan → feature; the row wants it
                // keyed by plan for one feature. Missing means included:
                // a plan the matrix has no row for has not been excluded.
                planRow={Object.fromEntries(
                  cat!.plans.map((p) => [p.code, cat!.plan_matrix[p.code]?.[f.key] ?? true]),
                )}
                onChanged={load}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
