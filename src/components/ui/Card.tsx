'use client';

import * as React from 'react';
import { cn } from './cn';

/**
 * The surface every profile card shares — one definition, so a card added
 * later cannot reintroduce a light-only `bg-white`. Opaque by design: glass
 * is reserved for overlays that sit over something worth seeing through.
 * `glow` is the section's own tint; it colours the depth, not the state.
 */
export const cardSurface: React.CSSProperties = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border)',
  boxShadow: 'var(--shadow-card)',
};

export const cardSurfaceGlow = (glow: string): React.CSSProperties => ({
  ...cardSurface,
  boxShadow: `var(--shadow-card), 0 18px 40px -26px ${glow}`,
});

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Enable mouse-tracking spotlight effect on hover */
  spotlight?: boolean;
  /** Size of the spotlight gradient in px */
  spotlightSize?: number;
  /** Show a border-beam glow on the card border */
  glow?: boolean;
}

export function Card({
  className,
  spotlight = false,
  spotlightSize = 300,
  glow = false,
  children,
  ...props
}: CardProps) {
  const handleMouseMove = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!spotlight) return;
      const { left, top } = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--spot-x', `${e.clientX - left}px`);
      e.currentTarget.style.setProperty('--spot-y', `${e.clientY - top}px`);
    },
    [spotlight],
  );

  const handleMouseLeave = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!spotlight) return;
    e.currentTarget.style.setProperty('--spot-x', `${-spotlightSize}px`);
    e.currentTarget.style.setProperty('--spot-y', `${-spotlightSize}px`);
  }, [spotlight, spotlightSize]);

  return (
    <div
      onPointerMove={handleMouseMove}
      onPointerLeave={handleMouseLeave}
      className={cn(
        'group relative overflow-hidden rounded-[var(--radius-xl,24px)]',
        'bg-[var(--bg-card)]',
        'border border-[var(--border)]',
        'shadow-[var(--shadow-card)]',
        'transition-all duration-250',
        'hover:shadow-[var(--shadow-card-hover)] hover:-translate-y-0.5',
        glow && 'ring-1 ring-[var(--brand)]/20',
        className,
      )}
      {...props}
    >
      {spotlight && (
        <div
          className="pointer-events-none absolute inset-0 z-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background: `radial-gradient(${spotlightSize}px circle at var(--spot-x, ${-spotlightSize}px) var(--spot-y, ${-spotlightSize}px), rgb(var(--rgb-brand) / 0.07), transparent 70%)`,
          }}
          aria-hidden
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4',
        'border-b border-[var(--border)] px-6 py-4',
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    // `children` is destructured and passed explicitly rather than arriving
    // inside {...props}. Identical at runtime; the difference is that a
    // heading whose content is spread in cannot be checked for having any,
    // and an empty heading is announced as a landmark with nothing in it.
    <h3
      className={cn(
        'text-[15px] font-semibold tracking-tight text-[var(--text-primary)]',
        className,
      )}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-[13px] text-[var(--text-muted)]', className)}
      {...props}
    />
  );
}

export function CardBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-6 py-5', className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-end gap-3',
        'border-t border-[var(--border)] px-6 py-3',
        className,
      )}
      {...props}
    />
  );
}
