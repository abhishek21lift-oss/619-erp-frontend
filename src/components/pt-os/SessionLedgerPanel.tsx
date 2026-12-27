'use client';

/**
 * PT session ledger (migration 311) — staff view and actions for one client.
 *
 * The ledger is the authoritative credit history once a client enrolls or
 * renews. This panel reads GET /api/pt-os/clients/:id/pt-ledger and exposes the
 * audited operations the backend offers: term corrections, pause/resume,
 * manual credits, adjustments, reversals and the org policy. Legacy
 * session_balance rows stay on the existing page above; nothing here rewrites
 * them.
 */

import { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle, ChevronDown, History, Loader2, MinusCircle, Pause, Play,
  Plus, RotateCcw, Settings2, SlidersHorizontal, Wallet,
} from 'lucide-react';
import { api } from '@/lib/api';
import type {
  PtLedgerClientOverview, PtLedgerEntry, PtLedgerPolicy, PtLedgerTerm,
} from '@/lib/api';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';
import { fmtDateMedium } from '@/lib/format';
import { toIntegerOrNull } from '@/lib/forms/normalize';
import { Button } from '@/components/ui';
import {
  CheckboxField, FormField, FormCard, FormSection, SelectInput, TextInput, useStandaloneField,
} from '@/components/ui/form';

function parseInteger(raw: string): number | null {
  const n = toIntegerOrNull(raw);
  return typeof n === 'number' && Number.isInteger(n) ? n : null;
}

function PolicyToggle({ name, label, checked, onChange }: {
  name: string;
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const field = useStandaloneField<boolean>(name, checked, onChange);
  return <CheckboxField field={field} label={label} />;
}

const STATUS_LABEL: Record<string, string> = {
  active: 'Active', scheduled: 'Scheduled', paused: 'Paused', expired: 'Expired', cancelled: 'Cancelled',
};

const ENTRY_LABEL: Record<string, string> = {
  grant: 'Term grant',
  consumption: 'Session used',
  manual_credit: 'Manual credit',
  manual_use: 'Manual credit used',
  adjustment: 'Adjustment',
  reversal: 'Reversal',
  carry_forward: 'Carried forward in',
  carry_out: 'Carried forward out',
};

const ENTRY_STYLE: Record<string, { bg: string; fg: string }> = {
  grant: { bg: 'var(--success-bg)', fg: 'var(--success-text)' },
  carry_forward: { bg: 'var(--success-bg)', fg: 'var(--success-text)' },
  manual_credit: { bg: 'var(--info-bg, var(--bg-subtle))', fg: 'var(--info-text, var(--text-primary))' },
  consumption: { bg: 'var(--danger-bg)', fg: 'var(--danger-text)' },
  manual_use: { bg: 'var(--danger-bg)', fg: 'var(--danger-text)' },
  carry_out: { bg: 'var(--warning-bg, var(--bg-subtle))', fg: 'var(--warning-text, var(--text-primary))' },
  adjustment: { bg: 'var(--warning-bg, var(--bg-subtle))', fg: 'var(--warning-text, var(--text-primary))' },
  reversal: { bg: 'var(--bg-subtle)', fg: 'var(--text-muted)' },
};

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

function termStatusStyle(status: string): React.CSSProperties {
  if (status === 'active') return { background: 'var(--success-bg)', color: 'var(--success-text)' };
  if (status === 'scheduled') return { background: 'var(--info-bg, var(--bg-subtle))', color: 'var(--info-text, var(--text-primary))' };
  if (status === 'paused') return { background: 'var(--warning-bg, var(--bg-subtle))', color: 'var(--warning-text, var(--text-primary))' };
  return { background: 'var(--bg-subtle)', color: 'var(--text-muted)' };
}

const emptyPolicy: PtLedgerPolicy = {
  carry_forward_mode: 'none',
  carry_forward_cap_sessions: null,
  grace_period_days: 0,
  booking_reservations_enabled: false,
  no_show_consumption_enabled: false,
  pause_extends_validity: false,
};

/** Compact entitlement summary for the client profile. */
export function ClientLedgerSummaryCard({ clientId }: { clientId: string }) {
  const [overview, setOverview] = useState<PtLedgerClientOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let live = true;
    setLoading(true);
    setError(null);
    if (typeof api.pt.ledger !== 'function') { setLoading(false); return () => { live = false; }; }
    api.pt.ledger(clientId)
      .then((r) => { if (live) setOverview(r.data); })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the session ledger.')); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [clientId]);

  useEffect(() => load(), [load]);

  const terms = overview?.terms ?? [];
  const reserved = terms.reduce((n, t) => n + Number(t.reserved || 0), 0);
  const activeTerms = terms.filter((t) => t.status === 'active' && t.valid_until);
  const nextExpiry = activeTerms.length
    ? activeTerms.reduce((min, t) => (String(t.valid_until) < min ? String(t.valid_until) : min), String(activeTerms[0].valid_until))
    : null;

  const tracked = overview != null && overview.authority !== 'unknown';

  return (
    <div aria-label="Session ledger summary">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[13px] font-[700]" style={{ color: 'var(--text-primary)' }}>
          <Wallet size={14} aria-hidden /> Session ledger
        </p>
        {tracked && (
          <Link
            href={`/pt-os/session-balance?client_id=${encodeURIComponent(clientId)}`}
            className="inline-flex min-h-[44px] items-center rounded-[10px] px-2.5 text-[12px] font-[700]"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>
            Manage sessions
          </Link>
        )}
      </div>

      {loading && !overview ? (
        <p className="mt-3 text-[12px]" style={{ color: 'var(--text-muted)' }}>Loading session ledger…</p>
      ) : error && !overview ? (
        <p className="mt-3 text-[12px]" style={{ color: 'var(--danger-text)' }}>{error}</p>
      ) : overview ? (
        <>
          {tracked && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Available', value: overview.term_balance },
                { label: 'Manual', value: overview.manual_balance },
                { label: 'Reserved', value: reserved },
                { label: 'Next expiry', value: nextExpiry ? fmtDateMedium(nextExpiry) : '—', small: true },
              ].map(({ label, value, small }) => (
                <div key={label} className="min-w-0 rounded-[14px] p-2.5" style={{ background: 'var(--bg-subtle)' }}>
                  <p className="text-[12px] font-[700] uppercase tracking-[0.05em]" style={{ color: 'var(--text-secondary)' }}>{label}</p>
                  <p className={`mt-0.5 font-[800] tabular-nums ${small ? 'text-[12.5px] leading-tight' : 'text-[18px] leading-tight'}`}
                    style={{ color: 'var(--text-primary)' }}>
                    {value}
                  </p>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-[12px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
            {overview.authority === 'ledger'
              ? 'Session ledger is authoritative for this client.'
              : overview.authority === 'legacy'
                ? 'This client is still on the legacy session balance; the ledger has no purchased terms yet.'
                : 'No session package on this term — sessions aren’t tracked in the ledger.'}
          </p>
        </>
      ) : null}
    </div>
  );
}

/** Full ledger panel mounted on the Session Balance page. */
export function SessionLedgerPanel({ clientId, onChanged }: {
  clientId: string;
  onChanged?: () => void;
}) {
  const uid = useId().replace(/[:]/g, '');
  const { toast } = useToast();
  const [data, setData] = useState<PtLedgerClientOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [openCorrect, setOpenCorrect] = useState<string | null>(null);

  const [manualQty, setManualQty] = useState('');
  const [manualUntil, setManualUntil] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [adjustTermId, setAdjustTermId] = useState('');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [correctUntil, setCorrectUntil] = useState('');
  const [correctDelta, setCorrectDelta] = useState('');
  const [correctReason, setCorrectReason] = useState('');
  const [policy, setPolicy] = useState<PtLedgerPolicy>(emptyPolicy);
  const [policyCapRaw, setPolicyCapRaw] = useState('');
  const [policyGraceRaw, setPolicyGraceRaw] = useState('0');

  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!clientId) { setData(null); setError(null); return; }
    let live = true;
    setLoading(true);
    setError(null);
    api.pt.ledger(clientId)
      .then((r) => {
        if (!live) return;
        setData(r.data);
        const loaded = r.data?.policy ? { ...emptyPolicy, ...r.data.policy } : emptyPolicy;
        setPolicy(loaded);
        setPolicyCapRaw(loaded.carry_forward_cap_sessions == null ? '' : String(loaded.carry_forward_cap_sessions));
        setPolicyGraceRaw(String(loaded.grace_period_days ?? 0));
      })
      .catch((err) => {
        if (live) setError(errorMessage(err, 'Could not load the session ledger.'));
      })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [clientId, tick]);

  const runAction = useCallback(async (action: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(successMessage);
      reload();
      onChanged?.();
      return true;
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update the session ledger.'));
      return false;
    } finally {
      setBusy(false);
    }
  }, [onChanged, reload, toast]);

  async function grantManual() {
    const qty = parseInteger(manualQty);
    if (qty === null || qty < 1) {
      toast.error('Enter a whole number of sessions (1 or more).');
      return;
    }
    if (manualUntil && !/^\d{4}-\d{2}-\d{2}$/.test(manualUntil)) {
      toast.error('Valid until must be a real date.');
      return;
    }
    const ok = await runAction(() => api.pt.manualCredit(clientId, {
      quantity: qty,
      ...(manualUntil ? { valid_until: manualUntil } : {}),
      ...(manualNote.trim() ? { note: manualNote.trim() } : {}),
    }), 'Manual credit added.');
    if (ok) { setManualQty(''); setManualUntil(''); setManualNote(''); }
  }

  async function useManual() {
    if (!data || data.manual_balance <= 0) return;
    if (!window.confirm(`Mark one manual session used? They have ${data.manual_balance} manual credits left.`)) return;
    await runAction(
      () => api.pt.useManualCredit(clientId, { quantity: 1 }),
      'Manual session used.',
    );
  }

  async function applyAdjustment() {
    const qty = parseInteger(adjustQty);
    if (qty === null || qty === 0) {
      toast.error('Adjustment must be a non-zero whole number.');
      return;
    }
    if (qty < 0 && !window.confirm(`Remove ${Math.abs(qty)} session credit(s)?`)) return;
    const ok = await runAction(() => api.pt.adjustLedgerCredit(clientId, {
      ...(adjustTermId ? { term_id: adjustTermId } : {}),
      quantity: qty,
      ...(adjustNote.trim() ? { note: adjustNote.trim() } : {}),
    }), 'Adjustment applied.');
    if (ok) { setAdjustQty(''); setAdjustNote(''); }
  }

  function startCorrection(term: PtLedgerTerm) {
    setOpenCorrect(term.id);
    setCorrectUntil(String(term.valid_until || '').slice(0, 10));
    setCorrectDelta('');
    setCorrectReason('');
  }

  async function submitCorrection(term: PtLedgerTerm) {
    const reason = correctReason.trim();
    if (!reason) { toast.error('A reason is required for a term correction.'); return; }
    const deltaRaw = correctDelta.trim();
    const delta = deltaRaw === '' ? null : parseInteger(deltaRaw);
    if (deltaRaw !== '' && (delta === null || delta === 0)) {
      toast.error('Session change must be a non-zero whole number.');
      return;
    }
    const until = correctUntil.trim();
    const validUntil = until && until !== String(term.valid_until || '').slice(0, 10) ? until : undefined;
    if (delta === null && validUntil === undefined) {
      toast.error('Nothing to correct: change the end date or the session count.');
      return;
    }
    if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) {
      toast.error('Valid until must be a real date.');
      return;
    }
    const ok = await runAction(() => api.pt.correctLedgerTerm(clientId, term.id, {
      ...(validUntil ? { valid_until: validUntil } : {}),
      ...(delta !== null ? { session_delta: delta } : {}),
      reason,
    }), 'Term corrected.');
    if (ok) setOpenCorrect(null);
  }

  async function pauseOrResume(term: PtLedgerTerm) {
    const pausing = term.status === 'active';
    if (!window.confirm(pausing ? `Pause ${term.package_name || 'this term'}?` : `Resume ${term.package_name || 'this term'}?`)) return;
    await runAction(
      () => (pausing ? api.pt.pauseLedgerTerm(clientId, term.id) : api.pt.resumeLedgerTerm(clientId, term.id)),
      pausing ? 'Term paused.' : 'Term resumed.',
    );
  }

  async function reverseEntry(entry: PtLedgerEntry) {
    if (!window.confirm(`Reverse this ${ENTRY_LABEL[entry.entry_type] || entry.entry_type} entry (${signed(entry.quantity)})?`)) return;
    await runAction(
      () => api.pt.reverseLedgerEntry(clientId, { ledger_id: entry.id }),
      'Ledger entry reversed.',
    );
  }

  async function savePolicy() {
    const grace = parseInteger(policyGraceRaw);
    if (grace === null || grace < 0 || grace > 365) {
      toast.error('Grace period must be a whole number of days between 0 and 365.');
      return;
    }
    let cap: number | null = null;
    if (policy.carry_forward_mode === 'capped') {
      cap = parseInteger(policyCapRaw);
      if (cap === null || cap < 1) {
        toast.error('Carry-forward cap must be a whole number of sessions (1 or more).');
        return;
      }
    }
    await runAction(() => api.pt.saveLedgerPolicy({
      ...policy,
      carry_forward_cap_sessions: cap,
      grace_period_days: grace,
    }), 'Ledger policy saved.');
  }

  if (!clientId) {
    return (
      <div className="rounded-[20px] p-6" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
          Select a client above to view their session ledger, terms and history.
        </p>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="rounded-[20px] p-6" role="status" aria-live="polite"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <p className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--text-muted)' }}>
          <Loader2 size={15} className="animate-spin" aria-hidden /> Loading session ledger…
        </p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-[20px] p-6" role="alert"
        style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' }}>
        <p className="flex items-center gap-2 text-[13px] font-[700]" style={{ color: 'var(--danger-text)' }}>
          <AlertTriangle size={15} aria-hidden /> {error}
        </p>
        <button type="button" onClick={reload}
          className="mt-3 rounded-[10px] px-3 py-2 text-[12px] font-[700]"
          style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const terms = data.terms ?? [];
  const entries = data.entries ?? [];
  const reserved = terms.reduce((n, t) => n + Number(t.reserved || 0), 0);
  const reversedIds = new Set(
    entries.map((e) => e.reverses_ledger_id).filter((id): id is string => Boolean(id)),
  );
  const manualUseId = `${uid}-manual-use`;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <section aria-label="Session ledger balance"
        className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-[780]" style={{ color: 'var(--text-primary)' }}>Session Ledger</h2>
            <p className="mt-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {data.authority === 'ledger'
                ? 'Ledger is authoritative for this client. Every credit change is append-only.'
                : data.authority === 'legacy'
                  ? 'This client is still on the legacy session balance. Purchased ledger terms will take over after migration.'
                  : 'No session package on this term — sessions aren’t tracked in the ledger.'}
            </p>
          </div>
          <span className="rounded-full px-2.5 py-1 text-[12px] font-[750] uppercase tracking-[0.05em]"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
            {data.authority === 'ledger' ? 'Ledger authoritative' : data.authority === 'legacy' ? 'Legacy balance' : 'Not tracked'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Available term sessions', value: data.term_balance },
            { label: 'Manual credits', value: data.manual_balance },
            { label: 'Reserved', value: reserved },
            { label: 'Terms', value: terms.length },
          ].map(({ label, value }) => (
            <div key={label} className="min-w-0 rounded-[14px] p-3" style={{ background: 'var(--bg-subtle)' }}>
              <p className="text-[12px] font-[700] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>{label}</p>
              <p className="mt-1 text-[20px] font-[850] leading-none tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-[14px] p-3 text-[12.5px]"
          style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)' }}>
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Terms */}
        <section aria-label="PT ledger terms"
          className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
          <h3 className="text-[14px] font-[760]" style={{ color: 'var(--text-primary)' }}>
            Terms ({terms.length})
          </h3>
          {terms.length === 0 ? (
            <p className="py-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              No ledger terms yet.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {terms.map((term) => {
                const label = term.package_name || 'PT term';
                const correcting = openCorrect === term.id;
                return (
                  <article key={term.id} className="rounded-[16px] p-3.5"
                    aria-label={`Term ${label}`}
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>{label}</p>
                        <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                          {fmtDateMedium(term.valid_from)} → {fmtDateMedium(term.valid_until)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full px-2 py-0.5 text-[12px] font-[750]"
                          style={termStatusStyle(term.status)}>
                          {STATUS_LABEL[term.status] || term.status}
                        </span>
                        <span className="rounded-full px-2 py-0.5 text-[12px] font-[700]"
                          style={{ background: 'var(--bg-card)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
                          {term.catalogue_mode ? 'Catalogue package' : 'Custom'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[16px] font-[800] tabular-nums" style={{ color: 'var(--success-text)' }}>{term.remaining}</p>
                        <p className="text-[12px] uppercase tracking-[0.04em]" style={{ color: 'var(--text-muted)' }}>
                          Remaining{term.session_count != null ? ` / ${term.session_count}` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[16px] font-[800] tabular-nums" style={{ color: 'var(--text-primary)' }}>{term.reserved}</p>
                        <p className="text-[12px] uppercase tracking-[0.04em]" style={{ color: 'var(--text-muted)' }}>Reserved</p>
                      </div>
                      <div>
                        <p className="text-[16px] font-[800] tabular-nums" style={{ color: 'var(--text-primary)' }}>{term.available}</p>
                        <p className="text-[12px] uppercase tracking-[0.04em]" style={{ color: 'var(--text-muted)' }}>Available</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {(term.status === 'active' || term.status === 'paused') && (
                        <button type="button" disabled={busy} onClick={() => pauseOrResume(term)}
                          aria-label={`${term.status === 'active' ? 'Pause' : 'Resume'} ${label}`}
                          className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-[700] disabled:opacity-50"
                          style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
                          {term.status === 'active' ? <Pause size={12} aria-hidden /> : <Play size={12} aria-hidden />}
                          {term.status === 'active' ? 'Pause' : 'Resume'}
                        </button>
                      )}
                      {['scheduled', 'active', 'paused'].includes(term.status) && (
                        <button type="button" disabled={busy}
                          aria-expanded={correcting}
                          onClick={() => (correcting ? setOpenCorrect(null) : startCorrection(term))}
                          aria-label={`Correct ${label}`}
                          className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-[700] disabled:opacity-50"
                          style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
                          <SlidersHorizontal size={12} aria-hidden /> {correcting ? 'Close correction' : 'Correct term'}
                        </button>
                      )}
                    </div>

                    {correcting && (
                      <div className="mt-3 space-y-2.5 rounded-[12px] p-3"
                        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                        <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                          The purchased snapshot stays intact. New end date moves the term (overlap-checked);
                          session change posts an audited compensating adjustment.
                        </p>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <FormField label="New end date">
                            <TextInput type="date" value={correctUntil}
                              onChange={(e) => setCorrectUntil(e.target.value)} />
                          </FormField>
                          <FormField label="Session change (+/−)">
                            <TextInput inputMode="numeric"
                              value={correctDelta}
                              onChange={(e) => setCorrectDelta(e.target.value)} />
                          </FormField>
                        </div>
                        <FormField label="Reason (required)">
                          <TextInput value={correctReason}
                            onChange={(e) => setCorrectReason(e.target.value)} />
                        </FormField>
                        <Button type="button" disabled={busy} onClick={() => submitCorrection(term)}
                          className="!rounded-[10px] !px-3 !py-2 !text-[12px] !font-[700]"
                          style={{ background: 'var(--gradient-brand)', color: '#fff' }}>
                          {busy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : null} Save correction
                        </Button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Manual credits + adjustments */}
        <div className="space-y-4">
          <FormCard>
          <FormSection index="01" title="Manual session credits" last
            description="Separate bucket — never auto-consumed by PT completions or renewals.">
            <div className="mb-3 flex items-center justify-between gap-3 rounded-[14px] p-3"
              style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
              <div>
                <p className="text-[12px] font-[700] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>Manual balance</p>
                <p className="text-[22px] font-[850] leading-tight tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {data.manual_balance}
                </p>
              </div>
              <Button id={manualUseId} type="button" disabled={busy || data.manual_balance <= 0}
                onClick={useManual}
                aria-label={`Use one manual session credit (${data.manual_balance} left)`}
                className="!rounded-[10px] !px-3 !py-2 !text-[12px] !font-[700] disabled:opacity-40"
                style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
                <MinusCircle size={13} aria-hidden /> Use 1
              </Button>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="Manual sessions to add">
                  <TextInput inputMode="numeric"
                    value={manualQty} onChange={(e) => setManualQty(e.target.value)} />
                </FormField>
                <FormField label="Expires on (optional)">
                  <TextInput type="date" value={manualUntil}
                    onChange={(e) => setManualUntil(e.target.value)} />
                </FormField>
              </div>
              <FormField label="Note (optional)">
                <TextInput value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)} />
              </FormField>
              <Button type="button" disabled={busy} onClick={grantManual}
                className="!w-full !rounded-[12px] !py-2.5 !text-[12.5px] !font-[700]"
                style={{ background: 'var(--gradient-brand)', color: '#fff' }}>
                {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Plus size={14} aria-hidden />} Add manual credit
              </Button>
            </div>
          </FormSection>
          </FormCard>

          <section aria-label="Adjust session credits"
            className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <h3 className="flex items-center gap-2 text-[13.5px] font-[760]" style={{ color: 'var(--text-primary)' }}>
              <SlidersHorizontal size={14} aria-hidden /> Adjust session credits
            </h3>
            <div className="mt-3 space-y-2.5">
              <FormField label="Apply to">
                <SelectInput value={adjustTermId}
                  onChange={(e) => setAdjustTermId(e.target.value)}>
                  <option value="">Manual bucket</option>
                  {terms.filter((t) => t.status !== 'expired').map((t) => (
                    <option key={t.id} value={t.id}>{t.package_name || 'PT term'} ({t.status})</option>
                  ))}
                </SelectInput>
              </FormField>
              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="Credit change (+/−)">
                  <TextInput inputMode="numeric"
                    value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} />
                </FormField>
                <FormField label="Note">
                  <TextInput value={adjustNote}
                    onChange={(e) => setAdjustNote(e.target.value)} />
                </FormField>
              </div>
              <Button type="button" disabled={busy} onClick={applyAdjustment}
                className="!w-full !rounded-[12px] !py-2.5 !text-[12.5px] !font-[700]"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>
                Apply adjustment
              </Button>
            </div>
          </section>
        </div>
      </div>

      {/* Policy */}
      <section aria-label="Session ledger policy"
        className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <details>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[13.5px] font-[760]" style={{ color: 'var(--text-primary)' }}>
              <Settings2 size={14} aria-hidden /> Studio ledger policy
            </span>
            <ChevronDown size={16} aria-hidden style={{ color: 'var(--text-muted)' }} />
          </summary>
          <p className="mt-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Applies to every client in this studio. Carry-forward only posts when an eligible renewal term activates.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Unused sessions at renewal">
              <SelectInput value={policy.carry_forward_mode}
                onChange={(e) => setPolicy((p) => ({ ...p, carry_forward_mode: e.target.value as PtLedgerPolicy['carry_forward_mode'] }))}>
                <option value="none">Do not carry forward</option>
                <option value="capped">Carry forward up to a cap</option>
                <option value="full">Carry forward all unused</option>
              </SelectInput>
            </FormField>
            <FormField label="Carry-forward cap (sessions)">
              <TextInput inputMode="numeric"
                disabled={policy.carry_forward_mode !== 'capped'}
                value={policyCapRaw}
                onChange={(e) => setPolicyCapRaw(e.target.value)} />
            </FormField>
            <FormField label="Grace period after expiry (days)">
              <TextInput inputMode="numeric"
                value={policyGraceRaw}
                onChange={(e) => setPolicyGraceRaw(e.target.value)} />
            </FormField>
            <div className="space-y-2 self-end">
              {([
                ['booking_reservations_enabled', 'Reserve a session when booking'],
                ['no_show_consumption_enabled', 'Charge no-shows as used'],
                ['pause_extends_validity', 'Paused days extend validity'],
              ] as const).map(([key, label]) => (
                <PolicyToggle key={key} name={key} label={label} checked={Boolean(policy[key])}
                  onChange={(next) => setPolicy((p) => ({ ...p, [key]: next }))} />
              ))}
            </div>
          </div>
          <Button type="button" disabled={busy} onClick={savePolicy}
            className="!mt-3 !rounded-[12px] !px-4 !py-2.5 !text-[12.5px] !font-[700]"
            style={{ background: 'var(--gradient-brand)', color: '#fff' }}>
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null} Save policy
          </Button>
        </details>
      </section>

      {/* History */}
      <section aria-label="Session ledger history"
        className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
        <h3 className="flex items-center gap-2 text-[13.5px] font-[760]" style={{ color: 'var(--text-primary)' }}>
          <History size={14} aria-hidden /> Ledger history ({entries.length})
        </h3>
        {entries.length === 0 ? (
          <p className="py-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            No ledger entries yet.
          </p>
        ) : (
          <ul className="mt-3 max-h-[440px] space-y-2 overflow-y-auto pr-1">
            {entries.map((entry) => {
              const style = ENTRY_STYLE[entry.entry_type] || ENTRY_STYLE.reversal;
              const typeLabel = ENTRY_LABEL[entry.entry_type] || entry.entry_type;
              const reversible = entry.entry_type !== 'reversal' && !reversedIds.has(entry.id);
              return (
                <li key={entry.id} className="flex items-start justify-between gap-3 rounded-[12px] p-3"
                  style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full px-2 py-0.5 text-[12px] font-[750]"
                        style={{ background: style.bg, color: style.fg }}>{typeLabel}</span>
                      <span className="text-[13px] font-[800] tabular-nums"
                        style={{ color: entry.quantity < 0 ? 'var(--danger-text)' : 'var(--text-primary)' }}>
                        {signed(entry.quantity)}
                      </span>
                      <span className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        {entry.package_name || (entry.term_id ? 'PT term' : 'Manual bucket')}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {fmtDateMedium(entry.created_at?.slice(0, 10))}
                      {entry.valid_until ? ` · valid until ${fmtDateMedium(entry.valid_until)}` : ''}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </p>
                  </div>
                  {reversible && (
                    <button type="button" disabled={busy} onClick={() => reverseEntry(entry)}
                      aria-label={`Reverse ${typeLabel} entry of ${signed(entry.quantity)}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-[9px] px-2 py-1.5 text-[12px] font-[700] disabled:opacity-50"
                      style={{ background: 'var(--bg-card)', color: 'var(--danger-text)', border: '1px solid var(--border)' }}>
                      <RotateCcw size={11} aria-hidden /> Reverse
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
