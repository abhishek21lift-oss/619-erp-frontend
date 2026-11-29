'use client';

import type { FitnessTier } from '@/lib/fitness-calculations';

export type PillTone = 'good' | 'brand' | 'warning' | 'danger' | 'neutral';

const TONE_STYLE: Record<PillTone, { background: string; color: string }> = {
  good: { background: 'var(--success-bg)', color: 'var(--success-text)' },
  brand: { background: 'var(--brand-soft)', color: 'var(--text-brand)' },
  warning: { background: 'var(--warning-bg)', color: 'var(--warning-text)' },
  danger: { background: 'var(--danger-bg)', color: 'var(--danger-text)' },
  neutral: { background: 'var(--bg-subtle)', color: 'var(--text-muted)' },
};

export function toneForTier(tier: FitnessTier | null): PillTone {
  if (tier === 'Optimal' || tier === 'Fit') return 'good';
  if (tier === 'Moderate') return 'warning';
  if (tier === 'Needs Attention') return 'danger';
  return 'neutral';
}

/** The word is always present, so status is never carried by colour alone. */
export function FitnessPill({ label, tone = 'neutral' }: { label: string; tone?: PillTone }) {
  return (
    <span
      className="inline-flex min-h-[24px] items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-[740]"
      style={TONE_STYLE[tone]}
    >
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'currentColor' }} />
      {label}
    </span>
  );
}
