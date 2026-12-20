'use client';

/**
 * The member portal's building blocks, shared by Workout, Diet and Check-in.
 *
 * Same visual language as the dashboard: neutral cards on the canvas, small
 * uppercase section labels, one accent colour, and no invented figures — a
 * section with nothing to show says so plainly instead of rendering zeros.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { animate, m, useReducedMotion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import { palette, rgba } from '@/lib/palette';
import { heroAccents, heroGradient } from './memberTheme';
import type { Accent } from './memberTheme';

export const MC = {
  // 500/700 are fills and icons. Words use the theme's text tones: the same
  // emerald-500 that tints a dot is 2.3:1 as a 15px label.
  primary: palette.blue[500],
  primaryDeep: palette.blue[700],
  success: palette.emerald[500],
  warning: palette.amber[500],
  danger: palette.red[500],
  primaryText: 'var(--action-text)',
  successText: 'var(--success-text)',
  warningText: 'var(--warning-text)',
  dangerText: 'var(--danger-text)',
  // Theme tokens, not fixed greys: gray-900 ink was invisible on the dark canvas.
  ink: 'var(--text-primary)',
  muted: 'var(--text-muted)',
};

export const EASE = [0.16, 1, 0.3, 1] as const;

/** "12 Mar 2026", or null. Never "Invalid Date". */
export function longDate(v: string | null | undefined): string | null {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * "fat_loss" → "Fat loss". Goals arrive as the trainer's goal codes; free-text
 * goals (already words) pass through with only the first letter raised.
 */
export function goalLabel(v: string | null | undefined): string | null {
  if (!v) return null;
  const t = v.replace(/_/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : null;
}

/**
 * Page hero: a compact gradient band with the page's icon, title and one line
 * of context, in the page's own accent colour. Deliberately one row tall
 * (~76px) — it sets the page apart without pushing the content down.
 */
export function PageTitle({ icon, title, sub, accent = 'workout', aside }: {
  icon: ReactNode;
  title: string;
  sub?: string | null;
  /** The page's colour, from the member spectrum. */
  accent?: Accent;
  /** An optional control on the right (e.g. Refresh). Render it light-on-dark. */
  aside?: ReactNode;
}) {
  const { to } = heroAccents[accent];
  return (
    <m.header
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE }}
      className="relative mb-4 flex items-center gap-3 overflow-hidden rounded-[22px] px-4 py-3.5 text-white"
      style={{ background: heroGradient(accent), boxShadow: `0 14px 30px -18px ${rgba(to, 0.7)}` }}
    >
      {/* One soft glow and a top sheen, for depth without height. */}
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full"
        style={{ background: 'radial-gradient(circle, rgb(var(--rgb-white) / 0.22), transparent 68%)' }} />
      <span aria-hidden className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(180deg, rgb(var(--rgb-white) / 0.08), transparent 45%)' }} />
      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-[14px]"
        style={{ background: 'rgb(var(--rgb-white) / 0.18)', border: '1px solid rgb(var(--rgb-white) / 0.28)' }}>
        {icon}
      </span>
      <div className="relative min-w-0 flex-1">
        <h1 className="truncate text-[20px] font-[850] leading-tight tracking-[-0.02em]">{title}</h1>
        {sub && <p className="mt-0.5 truncate text-[12.5px] font-[600] opacity-90">{sub}</p>}
      </div>
      {aside && <div className="relative shrink-0">{aside}</div>}
    </m.header>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[12px] font-[780] uppercase tracking-[0.13em]" style={{ color: MC.muted }}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-[16px] ${className}`}
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      {children}
    </div>
  );
}

/** Nothing to show yet — said as what happens next, not as an error. */
export function EmptyState({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <Card className="px-5 py-8 text-center">
      <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full"
        style={{ background: rgba(MC.primary, 0.1), color: MC.primary }}>
        {icon}
      </span>
      <p className="text-[14px] font-[750]" style={{ color: MC.ink }}>{title}</p>
      <p className="mx-auto mt-1.5 max-w-[320px] text-[12.5px] leading-relaxed" style={{ color: MC.muted }}>{body}</p>
    </Card>
  );
}

export function LoadError({ what, onRetry }: { what: string; onRetry?: () => void }) {
  return (
    <Card className="p-6 text-center">
      <p className="text-[14px] font-[700]" style={{ color: MC.ink }}>We could not load your {what}</p>
      <p className="mt-1.5 text-[12.5px]" style={{ color: MC.muted }}>
        Refresh the page, and tell your trainer if it keeps happening.
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry}
          className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[12px] px-4 text-[13px] font-[750] text-white transition-transform active:scale-[0.98]"
          style={{ background: MC.primary }}>
          Try again
        </button>
      )}
    </Card>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-4 flex items-center gap-3">
        <Skeleton className="rounded-[14px]" width={44} height={44} />
        <div className="flex-1">
          <Skeleton width="40%" height={16} />
          <Skeleton className="mt-2" width="33.333%" height={12} />
        </div>
      </div>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="mb-3 rounded-[16px]" height={110} />
      ))}
    </div>
  );
}

/** A small labelled figure, for macro targets and readings. */
export function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-[14px] px-3 py-2.5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      <p className="text-[12px] font-[720] uppercase tracking-[0.1em]" style={{ color: MC.muted }}>{label}</p>
      <p className="mt-1 text-[16px] font-[820] leading-none tabular-nums tracking-[-0.02em]"
        style={{ color: tone ?? MC.ink }}>
        {value}
      </p>
    </div>
  );
}

/** A figure that counts up once on mount; final value immediately under reduced motion. */
export function CountUp({ to, decimals = 0 }: { to: number; decimals?: number }) {
  const [v, setV] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) { setV(to); return; }
    const c = animate(0, to, { duration: 1.1, ease: EASE, onUpdate: setV });
    return () => c.stop();
  }, [to, reduce]);
  return <>{v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

/** The one full-width primary action at the foot of a member form. */
export function SubmitButton({ busy, busyLabel, children }: { busy: boolean; busyLabel: string; children: ReactNode }) {
  return (
    <button type="submit" disabled={busy}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-[13px] text-[14px] font-[750] text-white transition-[opacity,transform] active:scale-[0.98] disabled:opacity-60"
      style={{ background: MC.primary }}>
      {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden /> {busyLabel}</> : children}
    </button>
  );
}
