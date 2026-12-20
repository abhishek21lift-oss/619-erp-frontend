'use client';

// Storage Centre — what is in object storage, and whose is it?
//
// ── Every number on this screen is partial, and the screen says so ──────────
//
// Attribution happens at write time (there is no studio in an object key), so
// anything uploaded before the ledger existed has no row. The API returns
// `measuring_since` and this panel leads with it. The same discipline as the
// Billing Centre's un-itemised invoices and the AI Control Centre's unpriced
// models: a partial figure presented as a total gets budgeted against.
//
// ── Live, deleted and unattributed are three separate numbers ───────────────
//
// "What am I paying for" (live), "what could I reclaim" (soft-deleted) and
// "what could I not attribute" (no studio in scope at write time) answer
// different questions. Netting them together answers none of them, so they are
// never summed into one headline.
//
// ── Read-only, by construction ─────────────────────────────────────────────
//
// There is no delete button here and no way to fetch an object. This panel
// reports on the ledger; it cannot touch the bucket. Purging is a decision
// with no undo, and it does not belong behind a hover state on a table row.

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  HardDrive, Loader2, AlertTriangle, Building2, Trash2, FileQuestion,
  TrendingUp, Info, Layers, Pencil, Check, X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useCommandCenterRefresh } from '@/contexts/command-center-refresh';
import type {
  StorageOverview, StorageStudio, StorageTrendPoint, StorageObject,
} from '@/lib/api';
import { Panel, SectionLabel, Reveal } from './console';
import { CcBars, CcCard, CcDonut, CcStat } from './cc-viz';
import { errorMessage } from '@/lib/forms/errors';
import { TextInput } from '@/components/ui/form';

const RANGES = [7, 30, 90];

const nf = (n: number) => n.toLocaleString('en-IN');

/**
 * Binary units, because that is what object storage bills in and what every
 * other tool an operator has open will show. Two significant places below a
 * gigabyte and one above it — past that the extra digit is noise.
 */
function fmtBytes(n: number) {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${v.toFixed(i === 0 ? 0 : v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`;
}

function fmtWhen(iso: string | null) {
  if (!iso) return 'never';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 60) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDate(iso: string | null) {
  if (!iso) return 'unknown';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** `parq/pdf` → `Parq / Pdf`. The keys are internal; the labels are not. */
function prettyCategory(c: string) {
  return c.split('/').map((p) => p.replace(/[-_]/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())).join(' / ');
}

/* ── Coverage banner ─────────────────────────────────────────────────────────
   Deliberately the first thing on the page rather than a footnote. Everything
   below it is conditional on this sentence being read. */
function CoverageNote({ since }: { since: string | null }) {
  return (
    <div
      className="rounded-[14px] p-3.5"
      style={{ background: 'color-mix(in srgb, var(--brand) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--brand) 24%, transparent)' }}
    >
      <p className="flex items-start gap-2 text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        <Info size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--brand)' }} />
        <span>
          {since ? (
            <>
              These are bytes <strong style={{ color: 'var(--text-primary)' }}>accounted since {fmtDate(since)}</strong>,
              not everything in the bucket. Objects written before then were never
              recorded against a studio and are not counted here.
            </>
          ) : (
            <>
              Coverage is <strong style={{ color: 'var(--text-primary)' }}>unknown</strong> — the accounting
              start date could not be read, so treat every total below as a lower bound.
            </>
          )}
        </span>
      </p>
    </div>
  );
}

/* ── Usage against the allowance ─────────────────────────────────────────────
   Used and limit share one line because the interesting question is the ratio,
   not either number alone. The pencil edits the studio override; blank means
   unlimited (NULL), never 0 — 0 would lock the studio out instead of freeing
   it. */
export function StorageLimitCell({ row, onSaved }: { row: StorageStudio; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const limitBytes = row.limit_mb == null ? null : row.limit_mb * 1024 * 1024;
  const pct = limitBytes == null
    ? 0
    : Math.min(100, limitBytes > 0 ? (row.bytes / limitBytes) * 100 : 100);

  const start = () => {
    setValue(row.limit_mb == null ? '' : String(row.limit_mb));
    setError('');
    setEditing(true);
  };

  const save = async () => {
    const trimmed = value.trim();
    const mb = trimmed === '' ? null : Number(trimmed);
    if (mb !== null && (!Number.isFinite(mb) || !Number.isInteger(mb) || mb < 0)) {
      setError('Whole megabytes, 0 or more.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.superAdmin.updateOrg(row.organization_id, { storage_limit_mb: mb });
      setEditing(false);
      onSaved();
    } catch (e) {
      setError(errorMessage(e, 'Could not save the limit'));
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <div>
        <div className="flex items-center justify-end gap-1">
          <TextInput
            aria-label="Storage limit in megabytes"
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-[76px] py-1 text-right text-[12px] tabular-nums"
          />
          <button type="button" aria-label="Save" onClick={save} disabled={saving}
            className="grid h-6 w-6 place-items-center rounded-[7px]"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
          </button>
          <button type="button" aria-label="Cancel" onClick={() => setEditing(false)}
            className="grid h-6 w-6 place-items-center rounded-[7px]"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
            <X size={12} />
          </button>
        </div>
        {error && <p role="alert" className="mt-1 text-right text-[12px]" style={{ color: 'var(--danger-text)' }}>{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      <div className="min-w-0 text-right">
        <p className="tabular-nums text-[12px] font-[750]" style={{ color: 'var(--text-primary)' }}>
          {fmtBytes(row.bytes)} <span style={{ color: row.at_limit ? 'var(--danger-text)' : 'var(--text-muted)', fontWeight: 500 }}>
            / {row.limit_mb == null ? 'Unlimited' : fmtBytes(limitBytes!)}
          </span>
        </p>
        {limitBytes != null && (
          <div className="mt-1 ml-auto h-[4px] w-[72px] overflow-hidden rounded-full" style={{ background: 'var(--bg-subtle)' }}>
            <div className="h-full rounded-full"
              style={{ width: `${Math.max(3, pct)}%`, background: row.at_limit ? 'var(--danger)' : 'var(--brand)' }} />
          </div>
        )}
        <p className="mt-0.5 text-[12px]" style={{ color: row.at_limit ? 'var(--danger-text)' : 'var(--text-disabled)' }}>
          {row.at_limit ? 'at limit' : row.limit_source === 'studio' ? 'override' : row.limit_source === 'plan' ? 'plan' : 'no cap'}
        </p>
      </div>
      <button type="button" aria-label="Edit storage limit" title="Edit storage limit" onClick={start}
        className="grid h-6 w-6 shrink-0 place-items-center rounded-[7px]"
        style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
        <Pencil size={12} />
      </button>
    </div>
  );
}

/* ── Stored by studio ────────────────────────────────────────────────────────
   Ranked by live bytes. The usage column answers "how close is this studio to
   its allowance", which a bare number cannot. */
function StudioTable({ rows, onSaved }: { rows: StorageStudio[]; onSaved: () => void }) {
  if (!rows.length) {
    return (
      <Panel>
        <p className="py-8 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
          No studio has stored anything since accounting began.
        </p>
      </Panel>
    );
  }
  return (
    <Panel padded={false} className="overflow-hidden">
      <p className="px-4 pt-3 text-[12px] sm:hidden" style={{ color: 'var(--text-disabled)' }}>
        Swipe the table sideways for all columns.
      </p>
      <div className="overflow-x-auto" role="region" aria-label="Storage by studio" tabIndex={0}>
        <table className="w-full min-w-[700px] text-left">
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['Studio', 'Used / limit', 'Objects', 'Deleted', 'Last upload'].map((h, i) => (
                <th
                  key={h}
                  className={`px-4 py-2.5 text-[12px] font-[750] uppercase ${i === 0 ? '' : 'text-right'}`}
                  style={{ color: 'var(--text-muted)', letterSpacing: '0.12em' }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.organization_id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td className="px-4 py-3">
                  <p className="truncate text-[12.5px] font-[700]" style={{ color: 'var(--text-primary)' }}>
                    {r.organization_name}
                  </p>
                  <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
                    {r.plan_code || 'no plan'} · {r.categories} categor{r.categories === 1 ? 'y' : 'ies'}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <StorageLimitCell row={r} onSaved={onSaved} />
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  {nf(r.objects)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-[12px]"
                  style={{ color: r.deleted_bytes > 0 ? 'var(--text-secondary)' : 'var(--text-disabled)' }}>
                  {r.deleted_bytes > 0 ? fmtBytes(r.deleted_bytes) : '—'}
                </td>
                <td className="px-4 py-3 text-right text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {fmtWhen(r.last_upload_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ── The objects actually driving the bill ───────────────────────────────── */
function LargestTable({ rows }: { rows: StorageObject[] }) {
  if (!rows.length) {
    return (
      <Panel>
        <p className="py-8 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
          Nothing accounted yet.
        </p>
      </Panel>
    );
  }
  return (
    <Panel padded={false} className="overflow-hidden">
      <p className="px-4 pt-3 text-[12px] sm:hidden" style={{ color: 'var(--text-disabled)' }}>
        Swipe the table sideways for all columns.
      </p>
      <div className="overflow-x-auto" role="region" aria-label="Largest stored objects" tabIndex={0}>
        <table className="w-full min-w-[620px] text-left">
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['Object', 'Studio', 'Size', 'Uploaded'].map((h, i) => (
                <th
                  key={h}
                  className={`px-4 py-2.5 text-[12px] font-[750] uppercase ${i >= 2 ? 'text-right' : ''}`}
                  style={{ color: 'var(--text-muted)', letterSpacing: '0.12em' }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} style={{ borderBottom: '1px solid var(--border)' }}>
                <td className="max-w-[300px] px-4 py-2.5">
                  {/* The key, not a link. Nothing on this screen can serve a
                      file, and a link that looked like one would invite the
                      operator to open a client's signed consent form. */}
                  <p className="truncate font-mono text-[12px]" style={{ color: 'var(--text-primary)' }} title={r.key}>
                    {r.key}
                  </p>
                  <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
                    {prettyCategory(r.category)}{r.content_type ? ` · ${r.content_type}` : ''}
                  </p>
                </td>
                <td className="px-4 py-2.5 text-[12px]"
                  style={{ color: r.organization_name ? 'var(--text-secondary)' : 'var(--text-disabled)' }}>
                  {r.organization_name || 'unattributed'}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[12px] font-[700]" style={{ color: 'var(--text-primary)' }}>
                  {fmtBytes(r.bytes)}
                </td>
                <td className="px-4 py-2.5 text-right text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {fmtWhen(r.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export default function StorageCentre() {
  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState<StorageOverview | null>(null);
  const [studios, setStudios] = useState<StorageStudio[]>([]);
  const [trend, setTrend] = useState<StorageTrendPoint[]>([]);
  const [largest, setLargest] = useState<StorageObject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    Promise.all([
      api.superAdmin.storageOverview(days),
      api.superAdmin.storageByStudio(),
      api.superAdmin.storageTrend(days),
      api.superAdmin.storageLargest(20),
    ])
      .then(([o, s, t, l]) => {
        setOverview(o.data); setStudios(s.data); setTrend(t.data); setLargest(l.data);
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Could not load storage usage.')))
      .finally(() => setLoading(false));
  }, [days]);

  useEffect(() => { load(); }, [load]);
  useCommandCenterRefresh(load);

  // The share of live bytes that could not be attributed to any studio. Worth
  // naming as a percentage because it is the accuracy of every per-studio
  // figure below, not a curiosity.
  const unattributedPct = useMemo(() => {
    if (!overview || overview.bytes <= 0) return 0;
    return Math.round((overview.unattributed_bytes / overview.bytes) * 100);
  }, [overview]);

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-2.5 py-16">
        <Loader2 size={22} className="animate-spin" style={{ color: 'var(--brand)' }} />
        <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>Reading storage usage…</p>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="flex flex-col items-center gap-2.5 py-16 text-center">
        <AlertTriangle size={22} style={{ color: 'var(--danger-text)' }} />
        <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>{error || 'Could not load storage usage.'}</p>
        <button onClick={load} className="mt-1 text-[12px] font-[700]" style={{ color: 'var(--brand)' }}>Try again</button>
      </div>
    );
  }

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

      <CoverageNote since={overview.measuring_since} />

      <div>
        <SectionLabel hint={overview.measuring_since ? `since ${fmtDate(overview.measuring_since)}` : 'coverage unknown'}>
          Stored
        </SectionLabel>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <CcStat tone="orange"
            label="Live storage" value={fmtBytes(overview.bytes)}
            sub={`${nf(overview.objects)} object${overview.objects === 1 ? '' : 's'} · ${overview.studios} studio${overview.studios === 1 ? '' : 's'}`}
            icon={<HardDrive size={15} />}
          />
          <CcStat tone="sky"
            label={`Added · ${days}d`} value={fmtBytes(overview.bytes_added)}
            sub={`${nf(overview.objects_added)} new object${overview.objects_added === 1 ? '' : 's'}`}
            icon={<TrendingUp size={15} />}
          />
          <CcStat tone={overview.deleted_bytes > 0 ? 'pink' : 'teal'}
            label="Deleted · retained" value={fmtBytes(overview.deleted_bytes)}
            // A soft delete keeps the row (and its bytes in the ledger), so this
            // is "what the app deleted and kept the record of" — not a promise
            // that the bytes are still in the bucket. It can legitimately exceed
            // live storage when everything has been deleted.
            sub={`${nf(overview.deleted_objects)} deleted object${overview.deleted_objects === 1 ? '' : 's'} kept`}
            icon={<Trash2 size={15} />}
          />
          <CcStat
            label="Unattributed" value={fmtBytes(overview.unattributed_bytes)}
            // Shown even at zero: an operator needs to know this figure exists
            // and is being watched, not discover it the first time it is not
            // zero. It is exactly the gap between the platform total and the
            // sum of the per-studio rows below.
            sub={overview.unattributed_bytes > 0
              ? `${unattributedPct}% of live bytes have no studio`
              : 'every byte is attributed'}
            // Amber only once the gap is big enough to distort the per-studio
            // figures; below that it is brand like every other tile, so colour on
            // this screen always means "look here".
            tone={unattributedPct >= 10 ? 'orange' : 'purple'}
            icon={<FileQuestion size={15} />}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <CcCard tone="orange" eyebrow="Accounted per day" title={`${fmtBytes(trend.reduce((a, p) => a + p.bytes, 0))} over ${days} days`} icon={<TrendingUp size={15} />}>
          <CcBars tone="orange" height={150} format={fmtBytes}
            data={trend.map((p) => ({ label: new Date(p.day).toLocaleDateString('en-IN', { day: 'numeric' }), title: `${new Date(p.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${nf(p.objects)} objects`, value: p.bytes }))}
            empty="Nothing uploaded in this window" />
        </CcCard>
        <CcCard tone="purple" eyebrow="By category" title="What the bytes are" icon={<HardDrive size={15} />}>
          <CcDonut stack size={140} centerLabel="stored" format={fmtBytes}
            data={overview.by_category.map((c) => ({ label: prettyCategory(c.category), value: c.bytes }))}
            empty="No object accounted yet" />
        </CcCard>
      </div>

      <div>
        <SectionLabel hint={`${studios.length} studio${studios.length === 1 ? '' : 's'} with stored objects`}>
          By studio
        </SectionLabel>
        <Reveal delay={0.04}><StudioTable rows={studios} onSaved={load} /></Reveal>
        {overview.unattributed_bytes > 0 && (
          <p className="mt-2 flex items-start gap-1.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
            <Layers size={12} className="mt-0.5 shrink-0" />
            <span>
              These rows sum to {fmtBytes(overview.bytes - overview.unattributed_bytes)} — the
              remaining {fmtBytes(overview.unattributed_bytes)} was written with no studio in
              scope, or belonged to a studio that has since been deleted.
            </span>
          </p>
        )}
      </div>

      <div>
        <SectionLabel hint="largest first">Biggest objects</SectionLabel>
        <Reveal delay={0.04}><LargestTable rows={largest} /></Reveal>
      </div>

      <p className="flex items-start gap-1.5 pb-2 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
        <Building2 size={12} className="mt-0.5 shrink-0" />
        <span>
          Read-only. Nothing on this screen deletes an object or opens a file —
          it reports what the upload ledger recorded.
        </span>
      </p>
    </div>
  );
}
