'use client';

// The one card every screen in the Goal Setting module sits in.
//
// Before this, each of the nine steps carried its own copy of the same
// wrapper (card + accent bar + icon tile + "Step N of 8" heading) and the
// copies had drifted: the wizard has nine steps and said "of 8" in some
// headers and "of 9" in others. The heading is now derived from STEPS, so it
// cannot disagree with the wizard again, and a redesign of the step frame is
// one file rather than eleven.
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { indigo } from '@/lib/palette';
import { LAST_STEP } from './types';

interface GoalStepCardProps {
  /** Omit for a plain summary card with no header. */
  icon?: LucideIcon;
  title?: string;
  /** One line under the title — what this step is for. */
  hint?: string;
  /** Current step id; renders "Step n of N" in the header. */
  step?: number;
  /** Right-hand slot in the header, e.g. a live score chip. */
  badge?: ReactNode;
  children: ReactNode;
}

export function GoalStepCard({ icon: Icon, title, hint, step, badge, children }: GoalStepCardProps) {
  return (
    <section>
      {title && (
        <header className="mb-4 flex items-start gap-3.5">
          {Icon && (
            <div
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[13px]"
              style={{ background: `color-mix(in srgb, ${indigo[600]} 12%, transparent)`, color: indigo[600] }}
            >
              <Icon size={18} strokeWidth={1.75} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.018em] text-[color:var(--text-primary)]">{title}</h2>
            {(step || hint) && (
              <p className="mt-1 text-[12.5px] text-[color:var(--text-muted)]">
                {step ? `Step ${step} of ${LAST_STEP}${hint ? ` — ${hint}` : ''}` : hint}
              </p>
            )}
          </div>
          {badge && <div className="flex-shrink-0">{badge}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export default GoalStepCard;
