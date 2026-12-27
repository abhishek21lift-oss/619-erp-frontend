'use client';

import * as React from 'react';
import { cn } from '../cn';

export interface FormSectionProps {
  /** Two-digit section number rendered before the title, e.g. "01". */
  index?: string;
  title: string;
  /** Right-aligned note beside the title, e.g. "Optional". */
  note?: string;
  /** Optional muted line under the title. */
  description?: string;
  /** The last section omits the divider below it. */
  last?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * One editorial section inside a Quiet Studio form card.
 * Same anatomy as the numbered sections on /pt-os/new-client.
 */
export function FormSection({
  index, title, note, description, last = false, className, children,
}: FormSectionProps) {
  return (
    <section
      className={cn(!last && 'mb-7 border-b pb-7', className)}
      style={last ? undefined : { borderColor: 'var(--border)' }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          {index && (
            <span className="font-display text-[12px] font-[700] tracking-[0.03em]" style={{ color: 'var(--warning-text)' }}>
              {index}
            </span>
          )}
          <h2 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.018em]" style={{ color: 'var(--text-primary)' }}>
            {title}
          </h2>
        </div>
        {note && (
          <span className="shrink-0 text-[12px] font-[560]" style={{ color: 'var(--text-muted)' }}>{note}</span>
        )}
      </div>
      {description && (
        <p className="mt-1 text-[12.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>{description}</p>
      )}
      <div className="mt-3.5">{children}</div>
    </section>
  );
}
