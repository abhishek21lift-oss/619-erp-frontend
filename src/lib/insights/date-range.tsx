'use client';

/**
 * Canonical date-range controls for Insights — the ONE date/filter component.
 *
 * Replaces five hand-rolled twins (insights/traffic DateField,
 * insights/sessions HeroDate, insights/revenue year+range, leaderboard
 * presets, attendance single-day). All canonical Insights pages must use
 * <CanonicalDateRange /> (or <CanonicalHeroDateRange /> on dark heroes) so
 * date handling, clamping and presets stay identical.
 */

import { useMemo } from 'react';

type InsightsPreset = '7d' | '30d' | '90d' | 'month' | 'custom';

const PRESETS: Array<{ id: Exclude<InsightsPreset, 'custom'>; label: string; days: number | 'month' }> = [
  { id: '7d', label: '7D', days: 7 },
  { id: '30d', label: '30D', days: 30 },
  { id: '90d', label: '90D', days: 90 },
  { id: 'month', label: 'Month', days: 'month' },
];

export function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - (n - 1));
  return d.toISOString().slice(0, 10);
}

function inputClass(dark: boolean): string {
  return dark
    ? 'h-[44px] w-full min-w-0 rounded-[12px] px-3 text-[13px] font-[600] text-white outline-none'
    : 'h-9 w-full min-w-0 rounded-[10px] border px-2.5 text-[13px] font-medium outline-none';
}

function inputStyle(dark: boolean): React.CSSProperties {
  return dark
    ? { background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)', colorScheme: 'dark' }
    : { background: 'var(--bg-card)', borderColor: 'var(--border)', color: 'var(--text-primary)', colorScheme: 'light' };
}

function DateField({
  label,
  value,
  min,
  max,
  onChange,
  dark = false,
}: {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (v: string) => void;
  dark?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span
        className="mb-1 block text-[10.5px] font-[800] uppercase tracking-wider"
        style={dark ? { color: 'rgba(255,255,255,0.66)' } : { color: 'var(--text-muted)' }}
      >
        {label}
      </span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass(dark)}
        style={inputStyle(dark)}
      />
    </label>
  );
}

/** Two-column range that cannot outgrow its hero (the bug the twins fixed five times). */
export function CanonicalDateRange({
  from,
  to,
  onFrom,
  onTo,
  dark = false,
  max,
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  dark?: boolean;
  max?: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <DateField label="From" value={from} max={to} onChange={onFrom} dark={dark} />
      <DateField label="To" value={to} min={from} max={max} onChange={onTo} dark={dark} />
    </div>
  );
}
