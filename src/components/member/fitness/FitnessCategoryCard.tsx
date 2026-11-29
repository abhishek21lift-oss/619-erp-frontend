'use client';

import type { LucideIcon } from 'lucide-react';
import {
  Activity, CalendarDays, ChevronDown, Dumbbell, Gauge, HeartPulse, Move, Repeat, Ruler,
} from 'lucide-react';
import { longDate } from '@/components/member/MemberUI';
import { tint } from '@/lib/palette';
import type { CategoryKey, FitnessCategory } from './domains';
import { scoreLabel } from './domains';
import { FitnessPill, toneForTier } from './FitnessPill';

const ICONS: Record<CategoryKey, LucideIcon> = {
  bp: HeartPulse,
  anthropometric: Ruler,
  body: Activity,
  cardio: Gauge,
  strength: Dumbbell,
  endurance: Repeat,
  flexibility: Move,
};

function barColor(category: FitnessCategory): string {
  if (category.pct == null) return 'var(--border)';
  if (category.pct >= 70) return 'var(--success-text)';
  if (category.pct >= 50) return 'var(--warning-text)';
  return 'var(--danger-text)';
}

export default function FitnessCategoryCard({
  category,
  date,
  open,
  onToggle,
}: {
  category: FitnessCategory;
  date: string | null;
  open: boolean;
  onToggle: () => void;
}) {
  const Icon = ICONS[category.key];
  const detailsId = `fitness-category-${category.key}-details`;
  const assessedDate = longDate(date);
  return (
    <article
      id={`fitness-category-${category.key}`}
      className="overflow-hidden rounded-[20px] transition-shadow"
      style={{
        background: 'var(--bg-card)',
        border: `1px solid ${open ? tint(category.color, 0.45) : 'var(--border)'}`,
        boxShadow: open ? '0 10px 28px -22px rgba(15,23,42,0.45)' : 'none',
      }}
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px]"
            style={{ background: tint(category.color, 0.12), color: category.color }}
          >
            <Icon size={18} strokeWidth={2.1} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1.5">
              <h3 className="text-[13.5px] font-[780] leading-snug tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>
                {category.label}
              </h3>
              <FitnessPill
                label={category.status}
                tone={category.assessed ? toneForTier(category.tier) : 'neutral'}
              />
            </div>

            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span
                className="text-[23px] font-[830] leading-none tabular-nums tracking-[-0.03em]"
                style={{ color: category.assessed ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                {scoreLabel(category)}
              </span>
              {category.assessed && (
                <span className="text-[10px] font-[650] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                  points
                </span>
              )}
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full" aria-hidden
              style={{ background: 'var(--border)' }}>
              {category.pct != null && (
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, category.pct))}%`, background: barColor(category) }}
                />
              )}
            </div>

            {category.summary.length > 0 ? (
              <ul className="mt-3 space-y-1">
                {category.summary.map((text) => (
                  <li key={text} className="text-[11.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[11.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                {category.assessed ? 'No readings stored for this category.' : 'Not measured in this assessment.'}
              </p>
            )}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            <CalendarDays size={12} strokeWidth={2} aria-hidden />
            <span className="truncate">
              {assessedDate
                ? category.assessed ? `Assessed ${assessedDate}` : `Test ${assessedDate}`
                : 'Date not recorded'}
            </span>
          </p>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={detailsId}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-[10px] px-2 text-[11px] font-[740] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
            style={{ color: 'var(--text-brand)' }}
          >
            {open ? 'Hide details' : 'View details'}
            <ChevronDown
              size={14}
              aria-hidden
              className={`transition-transform duration-150 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {open && (
        <div id={detailsId} className="border-t px-4 pb-4 pt-3" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[9.5px] font-[760] uppercase tracking-[0.11em]" style={{ color: 'var(--text-muted)' }}>
            Measurements
          </p>
          {category.measurements.length > 0 ? (
            <dl className="mt-2 grid grid-cols-1 gap-1.5">
              {category.measurements.map((item) => (
                <div
                  key={`${item.label}-${item.value}`}
                  className="flex items-start justify-between gap-3 rounded-[12px] px-3 py-2"
                  style={{ background: 'var(--bg-subtle)' }}
                >
                  <dt className="min-w-0 text-[11px] font-[620]" style={{ color: 'var(--text-muted)' }}>
                    {item.label}
                  </dt>
                  <dd className="min-w-0 text-right">
                    <span className="block text-[11.5px] font-[760] tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {item.value}
                    </span>
                    {item.note && (
                      <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {item.note}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              No measurements were stored for this category.
            </p>
          )}
          <p className="mt-3 text-[10.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Recorded by your trainer. This view is read-only.
          </p>
        </div>
      )}
    </article>
  );
}
