'use client';

// AI Control Centre — who is spending the AI budget, and what are they allowed?
//
// ── Cost is shown only where it is known ─────────────────────────────────────
//
// Model rates are operator-entered; nothing here guesses a price. When any
// model in the window has no rate, the API returns it in `unpriced_models` and
// this panel labels the cost a FLOOR rather than a total. An understated
// number presented as complete is worse than no number, because it will be
// budgeted against.
//
// ── The limits are visible before they bite ──────────────────────────────────
//
// Enforcement ships off. An operator can set caps, see exactly who would be
// cut off, and only then switch enforcement on — at which point the confirm
// says how many studios are ALREADY over, because that is how many stop
// working the moment the switch flips.

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot, Loader2, AlertTriangle, Coins, Zap, Building2, Timer,
  ShieldAlert, Info, Save, Settings2, RotateCcw, Route, Cpu, RefreshCw,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useCommandCenterRefresh } from '@/contexts/command-center-refresh';
import type {
  AiOverview, AiStudioUsage, AiModelUsage, AiTrendPoint, AiSettings, AiRouting,
  AiEngineName, AiEngineSettings, AiEngineHealthResponse, AiEngineModel, AiEngineAuditEntry,
} from '@/lib/api';
import { Panel, SectionLabel, Reveal } from './console';
import { CcBars, CcCard, CcDonut, CcStat } from './cc-viz';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';
import {
  CheckboxField, FormField, SelectInput, TextInput, useStandaloneField,
} from '@/components/ui/form';

const RANGES = [7, 30, 90];

const nf = (n: number) => n.toLocaleString('en-IN');

/** Tokens get large fast; a raw count stops being readable past a million. */
function fmtTokens(n: number) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return nf(n);
}

function fmtINR(n: number) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function fmtWhen(iso: string | null) {
  if (!iso) return 'never';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

/* ── Trend ───────────────────────────────────────────────────────────────────
   One measure, one hue — the house convention set by the Analytics tab. Its
   own y-scale anchored at zero, so the height of the line means the value and
   not its distance from an arbitrary floor. */
/* ── Per-studio usage against allowance ─────────────────────────────────── */
function StudioTable({ rows, onChanged }: { rows: AiStudioUsage[]; onChanged: () => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState('');

  const setLimit = async (r: AiStudioUsage) => {
    const raw = window.prompt(
      `Monthly token allowance for ${r.organization_name}.\n\n`
      + `Used this month: ${nf(r.tokens_this_month)}\n`
      + 'Enter a number, or leave blank to exempt this studio entirely.',
      r.limit === null ? '' : String(r.limit),
    );
    if (raw === null) return;
    const trimmed = raw.trim();
    // Blank is meaningful: it exempts, which is different from clearing.
    const monthly = trimmed === '' ? null : Number(trimmed);
    if (monthly !== null && (!Number.isFinite(monthly) || monthly < 0)) {
      toast.error('Enter a non-negative number, or leave blank to exempt.');
      return;
    }
    const reason = window.prompt('Why? (recorded in the audit trail)') ?? '';
    setBusy(r.organization_id);
    try {
      await api.superAdmin.setOrgAiLimit(r.organization_id, { monthly_tokens: monthly, reason: reason.trim() });
      toast.success(monthly === null ? `${r.organization_name} is now exempt.` : `Cap set for ${r.organization_name}.`);
      onChanged();
    } catch (e) { toast.error(errorMessage(e, 'Could not set the allowance')); }
    finally { setBusy(''); }
  };

  const clearLimit = async (r: AiStudioUsage) => {
    setBusy(r.organization_id);
    try {
      await api.superAdmin.clearOrgAiLimit(r.organization_id);
      toast.success(`${r.organization_name} follows the platform default again.`);
      onChanged();
    } catch (e) { toast.error(errorMessage(e, 'Could not clear the allowance')); }
    finally { setBusy(''); }
  };

  if (!rows.length) {
    return <Panel><p className="py-8 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>No studio has used the AI Suite in this window.</p></Panel>;
  }

  return (
    <Panel padded={false}>
      {/* Scrolls inside its own box rather than pushing the page sideways. */}
      <div className="overflow-x-auto p-3.5 sm:p-5" role="region" aria-label="AI usage by studio" tabIndex={0}>
        <table className="w-full text-[12px]">
          <thead>
            <tr style={{ color: 'var(--text-disabled)' }}>
              {['Studio', 'Requests', 'Tokens', 'Cost', 'This month vs allowance', ''].map((h, i) => (
                <th key={h || i} className={`whitespace-nowrap pb-2 text-[12px] font-[750] uppercase tracking-wider ${i === 0 || i === 5 ? 'text-left' : 'text-right'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.organization_id} style={{ borderTop: '1px solid var(--border)' }}>
                <td className="py-2 pr-3">
                  <p className="truncate font-[650]" style={{ color: 'var(--text-primary)' }}>{r.organization_name}</p>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {r.plan_code || '—'} · {fmtWhen(r.last_used_at)}
                  </p>
                </td>
                <td className="py-2 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>{nf(r.requests)}</td>
                <td className="py-2 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtTokens(r.tokens)}</td>
                <td className="py-2 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {r.cost_inr > 0 ? fmtINR(r.cost_inr) : '—'}
                </td>
                <td className="py-2 pl-3 text-right">
                  {r.limit === null ? (
                    <span style={{ color: 'var(--text-muted)' }}>
                      {fmtTokens(r.tokens_this_month)} · {r.limit_source === 'studio' ? 'exempt' : 'unlimited'}
                    </span>
                  ) : (
                    <>
                      <span className="tabular-nums" style={{ color: r.over ? 'var(--danger-text)' : 'var(--text-secondary)' }}>
                        {fmtTokens(r.tokens_this_month)} / {fmtTokens(r.limit)}
                        {r.used_pct !== null && <span className="ml-1.5 text-[12px]">{r.used_pct}%</span>}
                      </span>
                      <span className="ml-1.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
                        {r.limit_source === 'default' ? '(default)' : ''}
                      </span>
                    </>
                  )}
                </td>
                <td className="py-2 pl-3 text-right whitespace-nowrap">
                  {busy === r.organization_id ? (
                    <Loader2 size={13} className="inline animate-spin" style={{ color: 'var(--brand)' }} />
                  ) : (
                    <>
                      <button onClick={() => setLimit(r)} className="text-[12px] font-[650]" style={{ color: 'var(--brand)' }}>
                        {r.limit_source === 'studio' ? 'Edit' : 'Set cap'}
                      </button>
                      {r.limit_source === 'studio' && (
                        <button onClick={() => clearLimit(r)} className="ml-2 text-[12px] font-[650]" style={{ color: 'var(--text-muted)' }}>
                          Clear
                        </button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ── Models ──────────────────────────────────────────────────────────────── */
function ModelTable({ rows, onRate }: { rows: AiModelUsage[]; onRate: (m: AiModelUsage) => void }) {
  if (!rows.length) {
    return <Panel><p className="py-8 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>No AI requests in this window.</p></Panel>;
  }
  return (
    <Panel padded={false}>
      <div className="overflow-x-auto p-3.5 sm:p-5" role="region" aria-label="AI usage by model" tabIndex={0}>
        <table className="w-full text-[12px]">
          <thead>
            <tr style={{ color: 'var(--text-disabled)' }}>
              {['Model', 'Requests', 'Tokens', 'Cost', 'Latency', 'Fallbacks'].map((h, i) => (
                <th key={h} className={`whitespace-nowrap pb-2 text-[12px] font-[750] uppercase tracking-wider ${i ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.provider}:${r.model}`} style={{ borderTop: '1px solid var(--border)' }}>
                <td className="py-2 pr-3">
                  <p className="truncate font-mono font-[650]" style={{ color: 'var(--text-primary)' }}>{r.model || '—'}</p>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{r.provider || '—'}</p>
                </td>
                <td className="py-2 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>{nf(r.requests)}</td>
                <td className="py-2 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtTokens(r.tokens)}</td>
                <td className="py-2 text-right tabular-nums">
                  {r.priced ? (
                    <span style={{ color: 'var(--text-secondary)' }}>{fmtINR(r.cost_inr)}</span>
                  ) : (
                    // Not "₹0" — that would read as free rather than unknown.
                    <button onClick={() => onRate(r)} className="text-[12px] font-[650]" style={{ color: 'var(--amber-700)' }}>
                      no rate set
                    </button>
                  )}
                </td>
                <td className="py-2 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>{r.avg_latency_ms}ms</td>
                <td className="py-2 text-right tabular-nums" style={{ color: r.fallbacks ? 'var(--amber-700)' : 'var(--text-muted)' }}>
                  {r.fallbacks}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ── Settings ────────────────────────────────────────────────────────────── */
function SettingsPanel({ settings, onChanged }: { settings: AiSettings; onChanged: () => void }) {
  const { toast } = useToast();
  const [dflt, setDflt] = useState(settings.default_monthly_tokens === null ? '' : String(settings.default_monthly_tokens));
  const [budget, setBudget] = useState(settings.monthly_cost_inr === null ? '' : String(settings.monthly_cost_inr));
  const [warn, setWarn] = useState(String(settings.warn_at_pct));
  const [saving, setSaving] = useState(false);

  const save = async (patch: Parameters<typeof api.superAdmin.saveAiSettings>[0], confirmMsg?: string) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setSaving(true);
    try {
      const r = await api.superAdmin.saveAiSettings(patch);
      toast.success(
        r.studios_already_over
          ? `Enforcement on — ${r.studios_already_over} studio${r.studios_already_over === 1 ? ' is' : 's are'} already over and will be refused.`
          : 'Saved.',
      );
      onChanged();
    } catch (e) { toast.error(errorMessage(e, 'Could not save')); }
    finally { setSaving(false); }
  };

  const enforcementField = useStandaloneField('enforcement_enabled', settings.enforcement_enabled, (next) => {
    save(
      { enforcement_enabled: next },
      next
        ? 'Switch on enforcement?\n\nStudios already over their allowance will start being refused immediately.'
        : undefined,
    );
  });

  const field = { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' } as const;

  return (
    <Panel>
      <p className="flex items-center gap-1.5 text-[12.5px] font-[760]" style={{ color: 'var(--text-primary)' }}>
        <Settings2 size={13} style={{ color: 'var(--text-disabled)' }} /> Allowances
      </p>

      <CheckboxField
        field={enforcementField}
        label="Enforce allowances"
        description="Off means limits are recorded and reported but never refuse a request."
        className="mt-3"
      />

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <FormField label="Default monthly tokens" density="compact" className="w-40">
          <TextInput
            value={dflt} onChange={(e) => setDflt(e.target.value)}
            inputMode="numeric" className="h-9 rounded-[9px] px-2.5 text-[12.5px]" style={field}
          />
        </FormField>
        <FormField label="Warn at %" density="compact" className="w-20">
          <TextInput
            value={warn} onChange={(e) => setWarn(e.target.value)} inputMode="numeric"
            className="h-9 rounded-[9px] px-2.5 text-[12.5px]" style={field}
          />
        </FormField>
        <FormField label="Monthly cost budget (₹)" density="compact" className="w-44">
          <TextInput
            value={budget} onChange={(e) => setBudget(e.target.value)}
            inputMode="decimal" className="h-9 rounded-[9px] px-2.5 text-[12.5px]" style={field}
          />
        </FormField>
        <button
          onClick={() => {
            // NaN would JSON-encode as null and silently CLEAR the budget.
            const cost = budget.trim() === '' ? null : Number(budget);
            if (cost !== null && (!Number.isFinite(cost) || cost < 0)) {
              toast.error('Monthly cost budget must be a non-negative number, or blank for none.');
              return;
            }
            save({
              default_monthly_tokens: dflt.trim() === '' ? null : Number(dflt),
              monthly_cost_inr: cost,
              warn_at_pct: Number(warn),
            });
          }}
          disabled={saving}
          className="flex h-11 items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-[700] text-white disabled:opacity-50"
          style={{ background: 'var(--brand)' }}
        >
          {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save
        </button>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
        <Info size={11} className="mt-0.5 shrink-0" />
        Blank tokens means unlimited; a blank cost budget means spend is reported
        but never graded. A studio with its own token cap ignores the default.
      </p>
    </Panel>
  );
}

/* ── Panel ───────────────────────────────────────────────────────────────── */
/* ── Model routing ───────────────────────────────────────────────────────── */

const TIERS = ['primary', 'secondary', 'fallback'] as const;
type Tier = (typeof TIERS)[number];

const TIER_BLURB: Record<Tier, string> = {
  primary: 'Coaching, workouts, diet — everything client-facing.',
  secondary: 'Operational lookups: attendance, clients, sessions.',
  fallback: 'Business reporting, and the safety net when a tier fails.',
};

/**
 * Which model each tier resolves to. Separate from Settings above, which
 * governs how much a studio may spend rather than what it spends it on —
 * a blank field here is not "no model", it is "follow the deploy's
 * environment variable", so the effective value is always shown beneath.
 */
function RoutingPanel({ routing, onChanged }: { routing: AiRouting; onChanged: () => void }) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<Record<Tier, string>>({
    primary: routing.override.primary ?? '',
    secondary: routing.override.secondary ?? '',
    fallback: routing.override.fallback ?? '',
  });
  const [busy, setBusy] = useState(false);

  const dirty = TIERS.some((t) => (draft[t].trim() || null) !== (routing.override[t] ?? null));

  const reset = () => setDraft({
    primary: routing.override.primary ?? '',
    secondary: routing.override.secondary ?? '',
    fallback: routing.override.fallback ?? '',
  });

  const save = async () => {
    setBusy(true);
    try {
      await api.superAdmin.saveAiRouting({
        // '' means "clear this override" and is sent as null, so the server can
        // tell it apart from "leave it alone" — an omitted field.
        primary_model: draft.primary.trim() || null,
        secondary_model: draft.secondary.trim() || null,
        fallback_model: draft.fallback.trim() || null,
      });
      toast.success('Model routing updated');
      onChanged();
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Could not update model routing.'));
    } finally { setBusy(false); }
  };

  return (
    <Panel>
      <div className="mb-3 flex items-start gap-2 rounded-[10px] p-2.5"
        style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
        <Info size={13} className="mt-[2px] shrink-0" style={{ color: 'var(--text-muted)' }} />
        <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Leave a tier blank to follow the deploy&rsquo;s environment variable. A model id is passed
          to the provider verbatim — one that does not exist there will fail every request on that
          tier until it is corrected, so change these one at a time and watch the fallback rate.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {TIERS.map((tier) => {
          const overridden = !!routing.override[tier];
          return (
            <div key={tier}>
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-[12.5px] font-[750] capitalize" style={{ color: 'var(--text-primary)' }}>
                  {tier}
                </span>
                <span className="text-[12px] font-[700] uppercase"
                  style={{ letterSpacing: '0.1em', color: overridden ? 'var(--brand)' : 'var(--text-disabled)' }}>
                  {overridden ? 'operator override' : routing.from_env[tier] ? 'from environment' : 'built-in default'}
                </span>
              </div>
              <p className="mb-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>{TIER_BLURB[tier]}</p>
              <FormField label={`${tier} model`} labelHidden>
                <TextInput
                  value={draft[tier]}
                  onChange={(e) => setDraft((d) => ({ ...d, [tier]: e.target.value }))}
                  spellCheck={false} autoComplete="off"
                  className="rounded-[10px] px-3 py-2 text-[12.5px]"
                  style={{
                    background: 'var(--bg-subtle)', border: '1px solid var(--border)',
                    color: 'var(--text-primary)', fontFamily: 'ui-monospace, monospace',
                  }}
                />
              </FormField>
              <p className="mt-1.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
                In force now: <span style={{ fontFamily: 'ui-monospace, monospace' }}>{routing.effective[tier]}</span>
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          onClick={save} disabled={!dirty || busy}
          className="flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3 text-[12px] font-[700] transition-opacity disabled:opacity-40"
          style={{ background: 'var(--brand)', color: '#fff' }}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          Save routing
        </button>
        {dirty && (
          <button
            onClick={reset}
            className="flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3 text-[12px] font-[650]"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
          >
            <RotateCcw size={13} /> Discard
          </button>
        )}
        <span className="flex items-center gap-1 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
          <Route size={11} />
          {/* updated_at alone is not a change: the settings row is created
              with a timestamp by its migration, so a platform nobody had
              touched read "Last changed by an operator today". Only a row
              that names who saved it has been changed. */}
          {routing.updated_at && (routing.updated_by_name || Object.values(routing.override ?? {}).some(Boolean))
            ? `Last changed by ${routing.updated_by_name ?? 'an operator'} ${fmtWhen(routing.updated_at)}`
            : 'Never changed — every tier is following the deploy'}
        </span>
      </div>
    </Panel>
  );
}

/* ── Exclusive engine switch ─────────────────────────────────────────────── */

const ENGINE_LABEL: Record<AiEngineName, string> = {
  openrouter: 'OpenRouter gateway',
  opencode: 'OpenCode',
};

const engineFieldStyle = {
  background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)',
} as const;

function ToolToggle({
  tool, checked, onToggle,
}: {
  tool: AiEngineSettings['allowed_tools'][number];
  checked: boolean;
  onToggle: () => void;
}) {
  const field = useStandaloneField(`opencode_tool_${tool.name}`, checked, onToggle);
  return <CheckboxField field={field} label={tool.label} description={tool.description} />;
}

/**
 * The master switch. One row decides which engine serves every NEW AI request:
 * in-flight requests keep the engine they started on, and a failure falls back
 * only to another model on the SAME engine. Switching to OpenCode needs an
 * explicit policy acknowledgment, a healthy runtime and an eligible model.
 */
function EnginePanel({ engine, onChanged }: { engine: AiEngineSettings; onChanged: () => void }) {
  const { toast } = useToast();
  const [selected, setSelected] = useState<AiEngineName>(engine.active_engine);
  const [model, setModel] = useState(engine.opencode_model ?? '');
  const [tools, setTools] = useState<string[]>(engine.opencode_allowed_tools);
  const [requireFree, setRequireFree] = useState(engine.opencode_require_free);
  const [allowPaid, setAllowPaid] = useState(engine.opencode_allow_paid);
  const [policyAck, setPolicyAck] = useState(engine.opencode_policy_ack);
  const [health, setHealth] = useState<AiEngineHealthResponse | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);
  const [models, setModels] = useState<AiEngineModel[]>([]);
  const [modelsBusy, setModelsBusy] = useState(false);
  const [modelsNote, setModelsNote] = useState('');
  const [audit, setAudit] = useState<AiEngineAuditEntry[]>([]);
  const [saving, setSaving] = useState(false);

  const requireFreeField = useStandaloneField('opencode_require_free', requireFree, (v: boolean) => {
    setRequireFree(v);
    if (v) setAllowPaid(false);
  });
  const allowPaidField = useStandaloneField('opencode_allow_paid', allowPaid, (v: boolean) => {
    setAllowPaid(v);
    if (v) setRequireFree(false);
  });
  const policyField = useStandaloneField('opencode_policy_ack', policyAck, (v: boolean) => setPolicyAck(v));

  useEffect(() => {
    let cancelled = false;
    api.superAdmin.aiEngineHealth()
      .then((r) => { if (!cancelled) setHealth(r.data); })
      .catch(() => { /* health is shown as unavailable until checked */ });
    api.superAdmin.aiEngineAudit({ limit: 10 })
      .then((r) => { if (!cancelled) setAudit(r.data); })
      .catch(() => { /* audit trail stays empty on failure, save still works */ });
    return () => { cancelled = true; };
  }, []);

  const checkHealth = async () => {
    setHealthBusy(true);
    try {
      const r = await api.superAdmin.aiEngineHealth();
      setHealth(r.data);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not check engine health.'));
    } finally { setHealthBusy(false); }
  };

  const loadModels = async () => {
    setModelsBusy(true);
    setModelsNote('');
    try {
      const r = await api.superAdmin.aiEngineModels({ engine: selected, refresh: true });
      setModels(r.data.models);
      if (r.data.stale) setModelsNote(r.data.problem || 'Showing the last cached catalogue.');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not load models for this engine.'));
    } finally { setModelsBusy(false); }
  };

  const dirty =
    selected !== engine.active_engine
    || (model.trim() || null) !== (engine.opencode_model ?? null)
    || [...tools].sort().join(',') !== [...engine.opencode_allowed_tools].sort().join(',')
    || requireFree !== engine.opencode_require_free
    || allowPaid !== engine.opencode_allow_paid
    || policyAck !== engine.opencode_policy_ack;

  const reset = () => {
    setSelected(engine.active_engine);
    setModel(engine.opencode_model ?? '');
    setTools(engine.opencode_allowed_tools);
    setRequireFree(engine.opencode_require_free);
    setAllowPaid(engine.opencode_allow_paid);
    setPolicyAck(engine.opencode_policy_ack);
  };

  const toggleTool = (name: string) => {
    setTools((prev) => (prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]));
  };

  const save = async () => {
    if (selected === 'opencode' && !policyAck) {
      toast.error('Acknowledge the OpenCode privacy and commercial-usage terms first.');
      return;
    }
    if (selected === 'opencode' && requireFree && allowPaid) {
      toast.error('Paid models cannot be allowed while free-only is enforced.');
      return;
    }
    const switching = selected !== engine.active_engine;
    if (switching) {
      const ok = window.confirm(
        `Switch all NEW AI requests to ${ENGINE_LABEL[selected]}?\n\n`
        + (selected === 'opencode'
          ? 'OpenCode will receive client coaching context. In-flight requests finish on the engine that started them; failures fall back only within the same engine.\n\n'
          : 'New requests use the OpenRouter gateway. In-flight requests finish on OpenCode; failures fall back only within the same engine.\n\n')
        + 'No restart or redeploy is required.',
      );
      if (!ok) return;
    }
    setSaving(true);
    try {
      await api.superAdmin.saveAiEngine({
        config_version: engine.config_version,
        active_engine: selected,
        opencode_model: model.trim() || null,
        opencode_allowed_tools: tools,
        opencode_require_free: requireFree,
        opencode_allow_paid: allowPaid,
        opencode_policy_ack: policyAck,
      });
      toast.success(switching
        ? `AI engine switched to ${ENGINE_LABEL[selected]}.`
        : 'AI engine settings updated.');
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save engine settings.'));
      if ((e as { status?: number } | null)?.status === 409) onChanged();
    } finally { setSaving(false); }
  };

  const eligible = models.filter((m) => m.eligible !== false);
  const modelOptions = model && !eligible.some((m) => m.id === model)
    ? [{ id: model, name: model, free: false, eligible: false } as AiEngineModel, ...eligible]
    : eligible;

  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[12.5px] font-[760]" style={{ color: 'var(--text-primary)' }}>
            <Cpu size={13} style={{ color: 'var(--text-disabled)' }} /> Exclusive AI engine
          </p>
          <p className="mt-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Exactly one engine serves every new AI request. Requests already running finish on the
            engine that started them, and there is no cross-engine fallback.
          </p>
        </div>
        <span className="rounded-full px-2.5 py-1 text-[12px] font-[750] uppercase"
          style={{ background: 'rgb(var(--rgb-brand) / 0.10)', color: 'var(--brand)', letterSpacing: '0.08em' }}>
          Active: {ENGINE_LABEL[engine.active_engine]}
        </span>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="AI engine">
        {(['openrouter', 'opencode'] as AiEngineName[]).map((name) => {
          const on = selected === name;
          const h = health?.engines?.[name];
          return (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => { setSelected(name); setModels([]); setModelsNote(''); }}
              className="rounded-[12px] p-3 text-left transition-colors"
              style={{
                background: on ? 'var(--bg-card)' : 'var(--bg-subtle)',
                border: `1px solid ${on ? 'var(--brand)' : 'var(--border)'}`,
              }}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-[700]" style={{ color: 'var(--text-primary)' }}>{ENGINE_LABEL[name]}</span>
                {name === engine.active_engine && (
                  <span className="text-[12px] font-[700] uppercase" style={{ color: 'var(--brand)' }}>in use</span>
                )}
              </span>
              <span className="mt-1 block text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {name === 'openrouter'
                  ? 'Existing OpenAI-compatible gateway path (OpenRouter / FreeLLMAPI).'
                  : 'Official OpenCode SDK runtime with isolated workspace and safe tool allowlist.'}
              </span>
              {h && (
                <span className="mt-1.5 flex items-center gap-1.5 text-[12px]"
                  style={{ color: h.ok ? 'var(--emerald-700)' : 'var(--amber-700)' }}>
                  <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: h.ok ? 'var(--emerald-500)' : 'var(--amber-500)' }} />
                  {h.state}{h.mode ? ` · ${h.mode}` : ''}{h.version ? ` · v${h.version}` : ''}
                  {typeof h.latency_ms === 'number' ? ` · ${h.latency_ms}ms` : ''}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button" onClick={checkHealth} disabled={healthBusy}
          className="flex min-h-[40px] items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-[650] disabled:opacity-50"
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
        >
          {healthBusy ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
          Check engine health
        </button>
        {health && (['openrouter', 'opencode'] as AiEngineName[]).map((name) => {
          const h = health.engines[name];
          if (!h || h.ok) return null;
          return (
            <span key={name} className="text-[12px]" style={{ color: 'var(--amber-700)' }}>
              {ENGINE_LABEL[name]}: {h.problem || h.state}
            </span>
          );
        })}
      </div>

      {selected === 'opencode' && (
        <div className="mt-4 rounded-[12px] p-3"
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <FormField label="OpenCode model" density="compact" className="min-w-[220px] flex-1">
              <SelectInput
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="h-9 rounded-[9px] px-2.5 text-[12.5px]"
                style={engineFieldStyle}
              >
                <option value="">Auto — first eligible catalogue model</option>
                {modelOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} · {m.free ? 'free' : 'paid'}{m.eligible === false ? ' · ineligible' : ''}
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <button
              type="button" onClick={loadModels} disabled={modelsBusy}
              className="flex min-h-[40px] items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-[650] disabled:opacity-50"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            >
              {modelsBusy ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
              Load models
            </button>
          </div>
          {modelsNote && (
            <p className="mt-1.5 text-[12px]" style={{ color: 'var(--amber-700)' }}>{modelsNote}</p>
          )}
          {models.length > 0 && (
            <p className="mt-1.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
              {eligible.length} eligible of {models.length} discovered models.
            </p>
          )}

          <div className="mt-3 flex flex-col gap-2">
            <CheckboxField
              field={requireFreeField}
              label="Require free models"
              description="Only models whose input/output/cache cost is zero are eligible."
            />
            <CheckboxField
              field={allowPaidField}
              label="Allow paid models"
              description="Requires turning off free-only enforcement; spend is recorded in the usage log."
            />
            <CheckboxField
              field={policyField}
              label="I reviewed the OpenCode provider's privacy and commercial-usage terms"
              description="Required before switching to OpenCode; client health context can be sent to the configured provider."
            />
          </div>

          <div className="mt-3">
            <p className="mb-1.5 text-[12px] font-[650]" style={{ color: 'var(--text-secondary)' }}>Allowed tools</p>
            <div className="flex flex-col gap-1.5">
              {engine.allowed_tools.map((t) => (
                <ToolToggle
                  key={t.name}
                  tool={t}
                  checked={tools.includes(t.name)}
                  onToggle={() => toggleTool(t.name)}
                />
              ))}
            </div>
            <p className="mt-1 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
              Shell, file edits, network access and subagents are permanently denied by the runtime.
            </p>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button" onClick={save} disabled={!dirty || saving}
          className="flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3 text-[12px] font-[700] text-white transition-opacity disabled:opacity-40"
          style={{ background: 'var(--brand)' }}
        >
          {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          {selected !== engine.active_engine ? `Switch to ${ENGINE_LABEL[selected]}` : 'Save engine settings'}
        </button>
        {dirty && (
          <button
            type="button" onClick={reset}
            className="flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3 text-[12px] font-[650]"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
          >
            <RotateCcw size={13} /> Discard
          </button>
        )}
        <span className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>
          {engine.updated_by_name
            ? `Last changed by ${engine.updated_by_name} ${fmtWhen(engine.updated_at)} · version ${engine.config_version}`
            : `Never changed · version ${engine.config_version}`}
        </span>
      </div>

      {audit.length > 0 && (
        <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
          <p className="mb-1.5 text-[12px] font-[650]" style={{ color: 'var(--text-secondary)' }}>Recent engine audit</p>
          <ul className="space-y-1">
            {audit.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-[12px]"
                style={{ color: 'var(--text-muted)' }}>
                <span>
                  <span className="font-[650]" style={{ color: 'var(--text-secondary)' }}>
                    {a.action === 'engine_switched'
                      ? `${ENGINE_LABEL[a.previous_engine ?? 'openrouter']} → ${ENGINE_LABEL[a.new_engine ?? 'openrouter']}`
                      : 'Settings updated'}
                  </span>
                  {a.actor_name ? ` · ${a.actor_name}` : ''} · v{a.config_version}
                </span>
                <span style={{ color: 'var(--text-disabled)' }}>
                  {new Date(a.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

export default function AiControlCentre() {
  const { toast } = useToast();
  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState<AiOverview | null>(null);
  const [studios, setStudios] = useState<AiStudioUsage[]>([]);
  const [models, setModels] = useState<AiModelUsage[]>([]);
  const [trend, setTrend] = useState<AiTrendPoint[]>([]);
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [routing, setRouting] = useState<AiRouting | null>(null);
  const [engine, setEngine] = useState<AiEngineSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    Promise.all([
      api.superAdmin.aiOverview(days), api.superAdmin.aiByStudio(days),
      api.superAdmin.aiByModel(days), api.superAdmin.aiTrend(days),
      api.superAdmin.aiSettings(), api.superAdmin.aiRouting(),
      api.superAdmin.aiEngine(),
    ])
      .then(([o, s, m, t, cfg, route, eng]) => {
        setOverview(o.data); setStudios(s.data); setModels(m.data);
        setTrend(t.data); setSettings(cfg.data); setRouting(route.data); setEngine(eng.data);
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Could not load AI usage.')))
      .finally(() => setLoading(false));
  }, [days]);

  useEffect(() => { load(); }, [load]);
  useCommandCenterRefresh(load);

  const setRate = async (m: AiModelUsage) => {
    if (!m.model) return;
    const p = window.prompt(`Prompt cost per 1,000 tokens for ${m.model} (₹):`, '0');
    if (p === null) return;
    const c = window.prompt(`Completion cost per 1,000 tokens for ${m.model} (₹):`, '0');
    if (c === null) return;
    if (![p, c].every((v) => Number.isFinite(Number(v)) && Number(v) >= 0)) {
      toast.error('Rates must be non-negative numbers.');
      return;
    }
    try {
      await api.superAdmin.saveAiRate(m.model, {
        provider: m.provider, prompt_per_1k_inr: Number(p), completion_per_1k_inr: Number(c),
      });
      toast.success(`Rate saved for ${m.model}.`);
      load();
    } catch (e) { toast.error(errorMessage(e, 'Could not save the rate')); }
  };

  const overCount = useMemo(() => studios.filter((s) => s.over).length, [studios]);

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-2.5 py-16">
        <Loader2 size={22} className="animate-spin" style={{ color: 'var(--brand)' }} />
        <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>Reading AI usage…</p>
      </div>
    );
  }

  if (error || !overview || !settings || !engine) {
    return (
      <div className="flex flex-col items-center gap-2.5 py-16 text-center">
        <AlertTriangle size={22} style={{ color: 'var(--danger-text)' }} />
        <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>{error || 'Could not load AI usage.'}</p>
        <button onClick={load} className="mt-1 text-[12px] font-[700]" style={{ color: 'var(--brand)' }}>Try again</button>
      </div>
    );
  }

  const partialCost = overview.unpriced_models.length > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-[11px] p-1" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
          {RANGES.map((d) => (
            <button
              key={d} onClick={() => setDays(d)}
              className="min-h-[44px] rounded-[8px] px-2.5 text-[12px] font-[700] transition-colors"
              style={days === d
                ? { background: 'var(--bg-card)', color: 'var(--text-primary)', boxShadow: '0 1px 3px rgb(var(--rgb-gray-900) / 0.10)' }
                : { color: 'var(--text-muted)' }}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>

      {overCount > 0 && (
        <div className="rounded-[14px] p-3.5"
          style={{ background: 'rgb(var(--rgb-amber-500) / 0.10)', border: '1px solid rgb(var(--rgb-amber-500) / 0.28)' }}>
          <p className="flex items-start gap-2 text-[12.5px] font-[700]" style={{ color: 'var(--amber-700)' }}>
            <ShieldAlert size={15} className="mt-0.5 shrink-0" />
            <span>
              {overCount} studio{overCount === 1 ? ' is' : 's are'} over the monthly allowance
              {settings.enforcement_enabled
                ? ' and being refused.'
                : ' — enforcement is off, so nothing is being refused.'}
            </span>
          </p>
        </div>
      )}

      <div>
        <SectionLabel hint={`last ${days} days`}>Usage</SectionLabel>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <CcStat tone="purple" label="Requests" value={nf(overview.requests)}
            sub={`${overview.users} people · ${overview.studios} studios`} icon={<Bot size={15} />} />
          <CcStat tone="indigo" label="Tokens" value={fmtTokens(overview.tokens)}
            sub={`${fmtTokens(overview.tokens_prompt)} in · ${fmtTokens(overview.tokens_completion)} out`} icon={<Zap size={15} />} />
          <CcStat tone={partialCost ? 'orange' : 'green'}
            label={partialCost ? 'Cost (partial)' : 'Cost'}
            value={fmtINR(overview.cost_inr)}
            // The honesty valve: the API told us some models have no rate, so
            // this figure is a floor and the tile says which ones are missing.
            // With no request at all there is nothing to have priced.
            sub={partialCost ? `excludes ${overview.unpriced_models.length} unpriced model${overview.unpriced_models.length === 1 ? '' : 's'}` : overview.requests ? 'all models priced' : 'no usage in this window'}
            icon={<Coins size={15} />} />
          {/* Latency and fallback are averages over requests; with none, a
              "0ms" and "0%" would read as a fast, reliable AI. */}
          <CcStat tone={overview.fallback_pct > 10 ? 'pink' : 'sky'} label="Avg latency"
            value={overview.requests ? `${nf(overview.avg_latency_ms)} ms` : '—'}
            sub={overview.requests ? `${overview.fallback_pct}% fell back to a backup model` : 'no request to time'}
            icon={<Timer size={15} />} />
        </div>
        {partialCost && (
          <p className="mt-2 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
            No rate set for {overview.unpriced_models.join(', ')} — their tokens are counted, their cost is not.
            Set a rate from the Models table below.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
        <CcCard tone="purple" eyebrow="Tokens per day" title={`${fmtTokens(trend.reduce((a, p) => a + p.tokens, 0))} across ${trend.length} days`} icon={<Zap size={15} />}>
          <CcBars tone="purple" height={150} format={fmtTokens}
            data={trend.map((p) => ({ label: new Date(p.day).toLocaleDateString('en-IN', { day: 'numeric' }), title: `${new Date(p.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${nf(p.requests)} requests`, value: p.tokens }))}
            empty={`No AI request in the last ${days} days`} />
        </CcCard>
        <CcCard tone="indigo" eyebrow="Model share" title="Requests by model" icon={<Bot size={15} />}>
          <CcDonut stack size={140} centerLabel="requests"
            data={models.slice(0, 6).map((mm) => ({ label: String(mm.model ?? 'unknown').split('/').pop() ?? 'unknown', value: mm.requests }))}
            empty="No request yet" />
        </CcCard>
      </div>

      <div>
        <SectionLabel hint="ranked by tokens">By studio</SectionLabel>
        <Reveal delay={0.1}><StudioTable rows={studios} onChanged={load} /></Reveal>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <SectionLabel hint="click an unpriced model to set its rate">Models</SectionLabel>
          <Reveal delay={0.14}><ModelTable rows={models} onRate={setRate} /></Reveal>
        </div>
        <div>
          <SectionLabel>Settings</SectionLabel>
          <Reveal delay={0.18}><SettingsPanel settings={settings} onChanged={load} /></Reveal>
        </div>
      </div>

      <div>
        <SectionLabel hint="one engine globally · applies to new requests · no restart">
          AI engine
        </SectionLabel>
        <Reveal delay={0.2}>
          <EnginePanel key={engine.config_version} engine={engine} onChanged={load} />
        </Reveal>
      </div>

      {routing && (
        <div>
          <SectionLabel hint="platform-wide, live within a minute, no redeploy">
            Model routing
          </SectionLabel>
          <Reveal delay={0.22}><RoutingPanel routing={routing} onChanged={load} /></Reveal>
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
        <Building2 size={11} className="mt-0.5 shrink-0" />
        Usage is attributed through the user account, so a trainer who moves studios takes
        their history with them — a sudden jump may be a transfer rather than a spike.
      </p>
    </div>
  );
}
