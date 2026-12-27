'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface StepCardProps {
  icon: LucideIcon;
  /** Chapter accent: icon tile and focus rings only, never a status. */
  accent: string;
  title: string;
  description?: string;
  badge?: string;
  children: ReactNode;
}

/** One chapter of the fitness wizard, as an editorial section inside the
 *  wizard's Quiet Studio form card. */
export function StepCard({ icon: Icon, accent, title, description, badge, children }: StepCardProps) {
  return (
    <section
      className="border-b pb-7 last:border-b-0 last:pb-0"
      style={{
        borderColor: 'var(--border)',
        // FloatInput focuses to --brand/--brand-soft, both derived from --gold.
        // Tinting them here gives each chapter's fields its own focus ring
        // without touching the 39 other screens that use the default amber.
        '--gold': accent,
        '--brand': accent,
        '--brand-soft': `color-mix(in srgb, ${accent} 12%, transparent)`,
      } as React.CSSProperties}
    >
      <div className="flex flex-wrap items-start gap-x-3.5 gap-y-2">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px]"
          style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent }}
        >
          <Icon size={18} />
        </span>
        <div className="flex-1">
          <h2 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.018em]" style={{ color: 'var(--text-primary)' }}>
            {title}
          </h2>
          {description && <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>{description}</p>}
        </div>
        {badge && (
          <span
            className="ml-auto shrink-0 rounded-full px-2.5 py-1 text-[12px] font-[700]"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
          >
            {badge}
          </span>
        )}
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export default StepCard;
