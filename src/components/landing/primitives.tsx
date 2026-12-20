import type { CSSProperties, ReactNode } from 'react';
import { C } from './tokens';

/**
 * Scroll-reveal wrapper. Fade + rise as the element enters the viewport.
 *
 * Pure CSS (globals.css `.landing-reveal`), starting visible: content renders
 * without JavaScript and browser support for scroll-driven animations is a
 * progressive enhancement, not a gate. `delay` is kept for call-site
 * compatibility; view timelines cannot stagger by time.
 */
export function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
  as = 'div',
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: 'div' | 'section';
}) {
  void delay;
  const Tag = as === 'section' ? 'section' : 'div';
  return (
    <Tag
      className={`landing-reveal${className ? ` ${className}` : ''}`}
      style={{ '--reveal-y': `${y}px` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

/** Page content column — the landing's single width rhythm. */
export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1024px] px-6 ${className}`}>{children}</div>;
}

/** Section shell: vertical rhythm + anchor offset for the fixed nav. */
export function Section({
  id,
  children,
  className = '',
  alt = false,
  'aria-labelledby': labelledBy,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
  /** Alternate band background for rhythm between sections. */
  alt?: boolean;
  'aria-labelledby'?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={`relative scroll-mt-24 py-24 sm:py-32 ${className}`}
      style={alt ? { background: C.canvasAlt } : undefined}
    >
      {children}
    </section>
  );
}

/** A short coloured label above a headline — sentence case, no pill. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-[17px] font-[600] tracking-[-0.01em]" style={{ color: C.blueHi }}>
      {children}
    </p>
  );
}

/**
 * Shared section header: eyebrow → display heading → lead paragraph.
 * `id` is also used as the aria-labelledby target for the section.
 */
export function SectionHeader({
  eyebrow,
  title,
  sub,
  align = 'center',
  id,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  align?: 'center' | 'left';
  id?: string;
}) {
  const center = align === 'center';
  return (
    <div className={center ? 'mx-auto max-w-[820px] text-center' : 'max-w-[820px]'}>
      <Reveal>
        <Eyebrow>{eyebrow}</Eyebrow>
      </Reveal>
      <Reveal delay={0.05}>
        <h2
          id={id}
          className="mt-3 text-[clamp(2rem,4.2vw,3.3rem)] font-[600] leading-[1.08] tracking-[-0.022em]"
          style={{ color: C.ink }}
        >
          {title}
        </h2>
      </Reveal>
      {sub && (
        <Reveal delay={0.1}>
          <p className="mt-5 text-[17px] leading-[1.5] sm:text-[19px]" style={{ color: C.muted }}>
            {sub}
          </p>
        </Reveal>
      )}
    </div>
  );
}
