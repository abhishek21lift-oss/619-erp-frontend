'use client';
/**
 * Daily check-in on member Home.
 *
 * A 10-second recovery log — energy, soreness and sleep — written into the
 * same journal as /member/habits. The backend merges partial values into an
 * existing day, so saving only energy here never erases water, steps or notes
 * logged on the journal page.
 *
 * The card loads on its own: a failed read leaves it empty but usable, and
 * hides the seven-day count rather than claiming zero. The count is fact, not
 * a streak; there is nothing to break.
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { triggerHaptic } from '@/components/common/PullToRefresh/utils';
import { api } from '@/lib/api';
import type { ProgressHabitLog } from '@/lib/api';
import { MC } from './MemberUI';

const SAVE_ERROR = "Couldn't save. Check your connection and try again.";
const SLEEP_ERROR = 'Enter sleep between 0 and 24 hours.';

/** "Fri, 13 Nov" from a date-only string, without shifting it by timezone. */
function dayLabel(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function Scale({ label, value, onChange, disabled }: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <span className="mb-1.5 block text-[12px] font-[700]" style={{ color: MC.muted }}>{label}</span>
      <div role="group" aria-label={`${label}, 1 low to 5 high`} className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n;
          return (
            <button key={n} type="button" aria-pressed={active} disabled={disabled}
              onClick={() => onChange(active ? null : n)}
              className="flex h-11 items-center justify-center rounded-[12px] text-[14px] font-[750] transition-colors disabled:opacity-50"
              style={{ background: active ? MC.primary : 'var(--bg-subtle)', color: active ? '#fff' : MC.ink }}>
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function DailyCheckin() {
  const [log, setLog] = useState<ProgressHabitLog | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [loggedDays, setLoggedDays] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(true);
  const [energy, setEnergy] = useState<number | null>(null);
  const [soreness, setSoreness] = useState<number | null>(null);
  const [sleep, setSleep] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const focusOnReturn = useRef(false);

  // After a save or a cancel the control that had focus unmounts; without this
  // focus falls to <body> and a keyboard member restarts from the page top.
  useEffect(() => {
    if (!focusOnReturn.current || editing || !log) return;
    focusOnReturn.current = false;
    summaryRef.current?.focus({ preventScroll: true });
  }, [editing, log]);

  useEffect(() => {
    let live = true;
    api.me.progress({ days: 7 })
      .then((r) => {
        if (!live) return;
        const d = r.data;
        setToday(d.today);
        setLoggedDays(d.habits.last_7_days.logged_days);
        const l = d.habits.today.log;
        setLog(l);
        if (l) {
          setEnergy(l.energy_level);
          setSoreness(l.soreness_level);
          setSleep(l.sleep_hours == null ? '' : String(l.sleep_hours));
          setEditing(false);
        }
      })
      .catch(() => { /* the card still accepts a check-in without the prefill */ })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);

  const hasAny = energy != null || soreness != null || sleep.trim() !== '';

  async function save() {
    if (!hasAny || saving) return;
    const sleepHours = sleep.trim() === '' ? null : Number(sleep);
    if (sleepHours != null && (!Number.isFinite(sleepHours) || sleepHours < 0 || sleepHours > 24)) {
      setError(SLEEP_ERROR);
      return;
    }

    const body: Record<string, unknown> = {};
    if (today) body.log_date = today;
    if (energy != null) body.energy_level = energy;
    if (soreness != null) body.soreness_level = soreness;
    if (sleepHours != null) body.sleep_hours = sleepHours;

    setSaving(true);
    setError(null);
    try {
      const r = await api.me.saveHabit(body);
      const first = log == null;
      setLog(r.data);
      if (first) setLoggedDays((n) => (n == null ? n : n + 1));
      focusOnReturn.current = true;
      setEditing(false);
      triggerHaptic(8);
    } catch {
      setError(SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    if (!log) return;
    setEnergy(log.energy_level);
    setSoreness(log.soreness_level);
    setSleep(log.sleep_hours == null ? '' : String(log.sleep_hours));
    setError(null);
    focusOnReturn.current = true;
    setEditing(false);
  }

  if (loading) {
    return <div aria-hidden className="mb-4 h-[220px] rounded-[18px]" style={{ background: 'var(--bg-subtle)' }} />;
  }

  const date = dayLabel(today);
  const parts: string[] = [];
  if (log?.energy_level != null) parts.push(`Energy ${log.energy_level}`);
  if (log?.soreness_level != null) parts.push(`Soreness ${log.soreness_level}`);
  if (log?.sleep_hours != null) parts.push(`${log.sleep_hours} h sleep`);
  const summary = ['Logged today', ...parts].join(' · ');
  const filled = loggedDays == null ? 0 : Math.min(loggedDays, 7);

  return (
    <section aria-label="Daily check-in" className="mb-4 rounded-[18px] p-4"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-[13px] font-[780]" style={{ color: MC.ink }}>Daily check-in</h2>
        {date && <span className="text-[11px] font-[650]" style={{ color: MC.muted }}>{date}</span>}
      </div>

      {!editing && log ? (
        <div className="flex items-center gap-2">
          <CheckCircle2 size={18} aria-hidden style={{ color: MC.success }} className="shrink-0" />
          <p ref={summaryRef} role="status" tabIndex={-1}
            className="min-w-0 flex-1 text-[13px] font-[700] leading-snug outline-none"
            style={{ color: MC.ink }}>{summary}</p>
          <button type="button" onClick={() => setEditing(true)}
            className="min-h-[44px] rounded-[12px] px-3 text-[13px] font-[750]"
            style={{ color: MC.primaryText }}>
            Edit
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <Scale label="Energy" value={energy} onChange={setEnergy} disabled={saving} />
          <Scale label="Soreness" value={soreness} onChange={setSoreness} disabled={saving} />
          <div className="flex items-end gap-2">
            <label htmlFor="daily-sleep" className="flex-1">
              <span className="mb-1.5 block text-[12px] font-[700]" style={{ color: MC.muted }}>Sleep</span>
              <input id="daily-sleep" type="number" inputMode="decimal" min={0} max={24} step={0.5}
                value={sleep} disabled={saving}
                onChange={(e) => { setSleep(e.target.value); setError(null); }}
                aria-invalid={error === SLEEP_ERROR}
                aria-describedby={error ? 'daily-checkin-error' : undefined}
                className="h-11 w-full rounded-[12px] px-3 text-[15px] font-[650] outline-none disabled:opacity-50"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: MC.ink }} />
            </label>
            <span className="pb-3 text-[13px] font-[650]" style={{ color: MC.muted }}>h</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void save()} disabled={!hasAny || saving}
              className="flex h-11 flex-1 items-center justify-center rounded-[14px] text-[14px] font-[800] text-white transition-transform active:scale-[0.98] disabled:opacity-50"
              style={{ background: MC.primary }}>
              {log ? 'Update check-in' : 'Save check-in'}
            </button>
            {log && (
              <button type="button" onClick={cancel} disabled={saving}
                className="h-11 shrink-0 rounded-[14px] px-4 text-[14px] font-[750] disabled:opacity-50"
                style={{ background: 'var(--bg-subtle)', color: MC.ink }}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {error && <p id="daily-checkin-error" role="alert" className="mt-2 text-[12px] font-[650]" style={{ color: MC.dangerText }}>{error}</p>}

      {loggedDays != null && (
        <div className="mt-3 flex items-center gap-2">
          <span aria-hidden className="flex flex-1 gap-1">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className="h-1.5 flex-1 rounded-full"
                style={{ background: i < filled ? MC.primary : 'var(--bg-subtle)' }} />
            ))}
          </span>
          <span className="shrink-0 text-[11px] font-[650]" style={{ color: MC.muted }}>
            Last 7 days · {loggedDays} logged
          </span>
        </div>
      )}

      <Link href="/member/habits"
        className="mt-1 flex min-h-[44px] items-center justify-end gap-0.5 text-[12px] font-[750]"
        style={{ color: MC.primaryText }}>
        More details <ChevronRight size={14} aria-hidden />
      </Link>
    </section>
  );
}
