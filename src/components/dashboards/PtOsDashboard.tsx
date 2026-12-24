'use client';

/**
 * PtOsDashboard — Premium, mobile-first fitness-business command center.
 *
 * Mobile-first design principles:
 *   • Content priority: the day first (today's sessions → next action → client
 *     signals), then the month (target, KPIs, renewals, money), then the
 *     secondary board behind one disclosure.
 *   • Touch-friendly targets: min 44px tap areas throughout
 *   • One column until xl, then a 7/5 day/month split
 *   • The day starts right under the hero; the onboarding quick-action strip
 *     lives in the secondary disclosure
 *   • Bottom padding clears the MobileBottomNav (h-16 + safe area)
 *   • No horizontal overflow — all containers use min-w-0, truncate, flex-wrap
 *
 * Data: two endpoints — /api/pt-os/dashboard + /api/pt-os/dashboard/ops
 * All figures are raw backend values or honestly-derived metrics.
 */

import { useCallback, useEffect, useId, useMemo } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { PullToRefresh } from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { cn } from '@/components/ui/cn';
import { palette } from '@/lib/palette';
import {
  Users, Wallet,
  ChevronRight,
  Target, Gauge,
  PartyPopper, TrendingUp, IndianRupee, Dumbbell,
} from 'lucide-react';
import Link from 'next/link';
import { refetchQuietly, useAsync } from '@/lib/use-async';
import { DashboardError } from '@/components/dashboards/primitives';
import NextBestActionCard from '@/components/dashboards/cockpit/NextBestActionCard';
import RosterSignalsCard from '@/components/pt-os/RosterSignalsCard';
import ProgressRadarCard from '@/components/dashboards/cockpit/ProgressRadarCard';
import RenewalsDueCard from '@/components/dashboards/cockpit/RenewalsDueCard';
import SessionActivityCard from '@/components/dashboards/cockpit/SessionActivityCard';
import {
  C, CountUp, EASE, Glass, SectionLabel, Skel, TrendBadge, fmtCompact, fmtINR,
} from '@/components/dashboards/cockpit/dashboardShared';
import { HeroHeader, NewStudioCard } from '@/components/dashboards/cockpit/HeroHeader';
import { MobileQuickActions, ScreeningGaps } from '@/components/dashboards/cockpit/ScreeningGapsCard';
import { TodayRevenue } from '@/components/dashboards/cockpit/TodayRevenueCard';
import { AICoach } from '@/components/dashboards/cockpit/AICoachCard';
import { TodaySchedule } from '@/components/dashboards/cockpit/TodayScheduleCard';
import { useAuth } from '@/lib/auth-context';
import { useFounder } from '@/lib/use-founder';
import http from '@/lib/http';
import dynamic from 'next/dynamic';
import type { TodayRoster, WorkoutPendingReview } from '@/lib/api';
import type { CoachBirthday } from '@/lib/coach-insights';
import {
  enamelFill, kpiTone, kpiSurface, monthInk, monthSurface, targetRingStops,
  canvasBackground, glassVars, type EnamelTone,
} from '@/components/dashboards/pastelTheme';

// The cockpit cards that used to live in this file stay re-exported here so
// existing imports (and the screen's own tests) keep one entry point.
export { QUICK_ACTIONS, ScreeningGaps } from '@/components/dashboards/cockpit/ScreeningGapsCard';
export { AICoach } from '@/components/dashboards/cockpit/AICoachCard';
export { TODAY_VISIBLE, buildTodayQueue } from '@/components/dashboards/cockpit/TodayScheduleCard';
export type { TodayRow } from '@/components/dashboards/cockpit/TodayScheduleCard';
// programmeNote lives in lib/today-notes so /pt-os/today can use it without
// importing the dashboard; re-exported here for callers that already do.
export { programmeNote } from '@/lib/today-notes';

// ─── Types ────────────────────────────────────────────────────────────────────
// Exported for the cockpit cards that take the same props without importing
// this 2,500-line module at runtime (type-only on their side).
export type DashData = {
  active_pt_clients: number;
  expired_clients: number;
  clients_with_balance: number;
  /** Owed AND past the end of the package it was owed for. */
  overdue_clients: number;
  total_monthly_pt_revenue: number;
  total_outstanding: number;
  /** Money actually banked today, from pt_payments — not contracted amounts. */
  today_collected: number;
  today_payments: number;
  revenueTrend: Array<{
    label: string; month: string; revenue: number; incentives: number;
  }>;
  /**
   * First-run only. Null (or absent, on a backend that predates it) once the
   * studio has an active or expired term, because the checklist is gone by
   * then. The counts are "clients who have finished this step", not booleans:
   * a studio can have two clients and intake done for one.
   */
  setup?: SetupProgress | null;
};

export type SetupProgress = {
  clients_added: number;
  intake_complete: number;
  plan_assigned: number;
};

type SessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export type OpsData = {
  /** Booked slots today. The dashboard only needs "is there work and is any
   *  of it cancelled", so the read no longer joins clients, trainers or the
   *  programme: Today's Sessions gets its rows from the roster endpoint. */
  today_sessions: Array<{
    id: string; status: SessionStatus;
  }>;
  /**
   * Clients whose programme says they train today but who have no booked slot.
   *
   * Not a nice-to-have: a studio that runs off programmes rather than the
   * appointment book has an empty pt_sessions table, and a "today" panel that
   * can only say "nothing scheduled" teaches the trainer to stop looking.
   */
  today_unscheduled: Array<{
    assignment_id: string; client_id: string;
    client_name: string | null; client_mobile: string | null;
    client_photo: string | null;
    plan_id: string; plan_name: string;
    planned_exercises: number;
    /** 'HH:MM' saved usual training time, or null when none is set. */
    start_time: string | null;
  }>;
  /**
   * Clients whose ENROLMENT says they train today.
   *
   * The third and last place the answer can live. Both lists above assume the
   * studio records its work where the dashboard already looks — an appointment
   * in pt_sessions, or a programme naming a weekday. A studio that does
   * neither was told "Nothing on today" every day, under a heading naming a
   * day its clients were training on.
   *
   * The day picker on the enrolment form is required and validated, so this is
   * filled in for every enrolled client, and until now nothing read it back
   * except the enrolment PDF.
   */
  today_enrolled?: Array<{
    client_id: string;
    client_name: string | null; client_photo: string | null;
    preferred_workout_time: string | null;
    preferred_training_days: string | null;
    trainer_name: string | null;
  }>;
  renewals_due: Array<{
    id: string; name: string; mobile: string | null;
    trainer_name: string | null; package_type: string | null;
    photo_url: string | null;
    pt_end_date: string; days_left: number;
    balance_amount: number; monthly_pt_amount: number;
  }>;
  top_dues: Array<{
    id: string; name: string; mobile: string | null;
    trainer_name: string | null; balance_amount: number;
    pt_end_date: string | null; due_status: 'overdue' | 'due';
  }>;
  session_stats: {
    this_month_total: number;
    this_month_completed: number;
    last_month_completed: number;
    /** Last month up to today's day-of-month, for an equal-period badge. */
    last_month_completed_to_date: number;
  };
  trainer_sessions: Array<{
    trainer_name: string; completed: number; scheduled: number; missed: number;
  }>;
};

/** A link that can carry the dashboard's entrance motion. */
const MotionLink = m.create(Link);

/**
 * The KPI sparkline, loaded on demand.
 *
 * recharts is ~100KB and this is the home screen, which did not import it at
 * all. Loading it eagerly would put a chart library in front of every
 * trainer's first paint for the sake of four 32px charts. The placeholder is
 * the chart's exact height, so the tile does not resize when the bars arrive.
 */
const KpiSparkline = dynamic(() => import('@/components/dashboards/KpiSparkline'), {
  ssr: false,
  loading: () => <div className="h-8" />,
});


// ─── Helpers ──────────────────────────────────────────────────────────────────
function momPct(trend: DashData['revenueTrend'] | undefined, key: 'revenue' | 'incentives'): number | null {
  if (!trend || trend.length < 2) return null;
  const prev = Number(trend[trend.length - 2]?.[key] ?? 0);
  const curr = Number(trend[trend.length - 1]?.[key] ?? 0);
  if (prev === 0) return null;
  return ((curr - prev) / prev) * 100;
}

// ─── Section 3 — KPI Stat Cards ────────────────────────────────────────────────
//
// ── What these are, as a form ─────────────────────────────────────────────
//
// Each card answers with ONE number, so each card is a stat tile. A tile is
// allowed to carry a sparkline, but only where a real series belongs to that
// metric — and only two of these have one. `revenueTrend` carries six months
// of revenue and of incentives, and nothing else on this endpoint is a
// series at all.
//
// That mattered more than it sounds. Active Clients used to render
// `trend={revTrend} pct={revMoM}` — the REVENUE sparkline, under the client
// count, with revenue's month-on-month percentage in the badge beside it. A
// studio reading "Active Clients 42 ↑12%" was being told revenue grew 12%.
// Both numbers were true and neither was about clients. Nothing in the
// rendering could give it away: a plausible chart under a plausible number.
//
// So a tile takes a series only when the series is its own, and Active
// Clients and Active Share are now bare numbers. A stat tile with no chart is a
// legitimate answer; a chart of the wrong thing is not.
//
// ── Colour ────────────────────────────────────────────────────────────────
//
// The colour budget on this screen belongs to the hero and the goal ring, so
// the tiles are surfaces: card ground, ink figure, muted label and foot. The
// icon is a 13px muted mark beside its label — the approved design's form —
// rather than a tinted chip, because three chips in a row re-create the
// colour grid the hero is meant to win.
//
// The figure is always ink. It was once set in each card's own hue, which put
// a 21px number at 2.5:1 on two of them and read red on "Commission" — a cost,
// not a fault. Ink for the number costs nothing and is the only value that
// stays legible on every theme.

function StatCard({
  icon, label, value, sub, delay = 0, href, trend, pct, format, className, tone,
}: {
  icon: React.ReactNode; label: string; value: string; sub?: string;
  delay?: number; href: string;
  /** Six months of THIS metric. Omit it unless the series is genuinely this card's. */
  trend?: { label: string; value: number }[]; pct?: number | null;
  /** How the sparkline's tooltip renders a value. */
  format?: (n: number) => string;
  /** Responsive visibility, for cards that only belong on some screen sizes. */
  className?: string;
  /** The tile's family: a soft wash, a text-safe icon tone and its chart hue. */
  tone?: { wash: string; ink: string; chart: string; icon?: EnamelTone };
}) {
  const reduce = useReducedMotion() ?? false;
  return (
    <MotionLink
      href={href}
      initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4, ease: EASE }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      // 6:5 rather than square. A square at two per row is ~195px on a phone
      // and most of the upper half was empty — the label sat alone at the top
      // with the figure pinned to the bottom. Trading that dead band for a
      // shorter tile and a bigger number spends the same pixels on the thing
      // the tile is for. Still one ratio for all three, so the grid stays even.
      className={cn(
        // 6:5 on a phone; on a desktop the tile is wide enough that the same
        // ratio turns into ~330px of empty middle around one number, so the
        // three metrics sit in a compact 21st-style strip instead.
        'group relative flex aspect-[6/5] cursor-pointer flex-col overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--bg-card)] shadow-[var(--shadow-card)] transition-shadow duration-200 hover:shadow-[var(--shadow-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--action)] sm:rounded-[28px] lg:aspect-auto lg:min-h-[140px]',
        className,
      )}
      style={tone ? kpiSurface(tone.wash) : undefined}
    >
      {/* min-h-0 is load-bearing. A flex item defaults to min-height:auto,
          so this block refused to shrink below its own content and pushed
          the foot band out through the bottom of the tile — where
          overflow-hidden sliced the sparkline in half. */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col p-3 sm:p-3.5">
        <div className="flex items-start justify-between gap-2">
          <p className="mt-1 text-[12px] font-[800] uppercase tracking-[0.1em]" style={{ color: C.muted }}>{label}</p>
          <span aria-hidden
            className={`flex shrink-0 items-center justify-center [&>svg]:h-[15px] [&>svg]:w-[15px] ${tone?.icon ? 'h-8 w-8 rounded-[11px] sm:h-9 sm:w-9 sm:rounded-[12px]' : 'h-6 w-6 rounded-[8px]'}`}
            style={tone?.icon ? enamelFill(tone.icon) : undefined}>{icon}</span>
        </div>

        <div className="mt-auto">
          <p className="text-[28px] font-[900] leading-none tracking-[-0.04em] tabular-nums sm:text-[32px]" style={{ color: C.ink }}>{value}</p>
          {(sub || (pct !== undefined && pct !== null)) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {sub && <p className="line-clamp-2 text-[12px] font-[650] leading-tight" style={{ color: C.muted }}>{sub}</p>}
              {pct !== undefined && <TrendBadge pct={pct ?? null} />}
            </div>
          )}
        </div>
      </div>

      {/* Every card ends on the same band, so the row lines up whatever each
          one carries. A chart where there is a series worth drawing; the
          surface's own subtle ground where there is not.

          THREE POINTS IS THE FLOOR. Two months render as two half-width slabs
          — one pale, one solid — which is not a sparkline, it is a
          broken-looking pair of blocks, and that is what a new studio with
          two months of history was being shown. A shape needs three readings
          before it is a shape.

          data-kpi-foot marks the band on BOTH branches. It is what makes
          "every card ends the same way" assertable: without it a test can
          only see the chart, and the fallback could be deleted — taking the
          grid's level bottom edge with it — while every assertion still
          passed. */}
      {trend && trend.length >= 3 ? (
        <div data-kpi-foot className="relative z-10 h-[30px] w-full border-t border-[var(--border)] px-2.5"
          style={{ background: tone ? `color-mix(in srgb, ${tone.wash} 7.84%, transparent)` : 'var(--bg-subtle)' }}>
          {/* Padded clear of the tile's own corner radius. Full-bleed, the
              outermost bar on each side ran into the rounded corner and came
              out as a half-bar with a diagonal bite taken out of it. */}
          <KpiSparkline
            data={trend} color={tone?.chart ?? palette.indigo[500]} metric={label} format={format} height={30}
            trackFill={tone ? `color-mix(in srgb, ${tone.wash} 18.04%, transparent)` : 'var(--action-soft)'}
          />
        </div>
      ) : (
        <div data-kpi-foot aria-hidden className="relative z-10 h-[30px] w-full border-t border-[var(--border)]"
          style={{ background: tone ? `color-mix(in srgb, ${tone.wash} 7.84%, transparent)` : 'var(--bg-subtle)' }} />
      )}
    </MotionLink>
  );
}

// ─── Monthly revenue target ───────────────────────────────────────────────────
//
// The month's commitment, on the dashboard rather than only on the revenue
// page. It is the one number on either screen that is a DECISION rather than a
// report — every KPI beside it describes what happened; this says what the
// studio is trying to do about it — and it was two taps away on a screen
// nobody opens mid-shift.
//
// Read-only here, on purpose. Setting a target is irreversible for the month
// (UNIQUE (organization_id, period), no update route), so it keeps its
// confirmation flow on /insights/revenue where there is room to explain the
// lock. This card shows the state and links there; it never offers the form.
//
// Same endpoint as MonthlyTargetHero, so the two cannot disagree.

export type RevenueTargetData = {
  period: string;
  target_amount: number | null;
  achieved: number;
  balance: number | null;
  surplus: number | null;
  pct: number | null;
  locked: boolean;
  set_by_name: string | null;
  can_set: boolean;
};

/**
 * The month's status in one phrase, coloured by whether it is earned.
 *
 * Pace-aware rather than a flat threshold: 40% of target on the 5th is fine
 * and 40% on the 28th is not, and a card that called both "behind" would be
 * ignored by the end of the first week. Exported and pure so the boundaries
 * can be asserted on data — they are invisible in a screenshot.
 */
export function targetTone(pct: number, daysLeft: number, totalDays: number): {
  ring: string; ink: string; label: string; icon: 'smashed' | 'up' | 'warn';
} {
  if (pct >= 100) return { ring: C.success, ink: palette.emerald[700], label: 'Target smashed', icon: 'smashed' };
  // Share of the month already gone. A target is "on pace" if collection has
  // kept up with the calendar.
  const elapsed = totalDays > 0 ? 1 - daysLeft / totalDays : 0;
  const pace = elapsed * 100;
  if (pct >= pace) return { ring: C.success, ink: palette.emerald[700], label: 'On track', icon: 'up' };
  if (pct >= pace * 0.7) return { ring: C.warning, ink: palette.amber[700], label: 'Slightly behind', icon: 'warn' };
  return { ring: C.danger, ink: palette.red[700], label: 'Behind pace', icon: 'warn' };
}

/** Days remaining in the current month, counting today. */
export function daysLeftInMonth(now = new Date()): number {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return last - now.getDate() + 1;
}

/**
 * The month's progress as a vivid gradient ring on a satin light face.
 *
 * The stroke runs amber → pink → violet → blue, with a dashed halo and a
 * small marker at the tip. The status tone from `targetTone` still colours the
 * marker, so green / amber / red keep meaning what they meant.
 */
function TargetRing({ pct, colour, size = 136 }: { pct: number; colour: string; size?: number }) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const gradId = `target-ring-${uid}`;
  const glowId = `target-glow-${uid}`;
  const stroke = 13;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  // The STROKE clamps — a ring cannot draw past full. The NUMBER does not.
  // The revenue page's ring clamped both, so a studio that collected ₹20,000
  // against a ₹1,000 target read "100% OF TARGET" while the line underneath
  // said ₹20,000 of ₹1,000. The ring is decoration; the figure is the claim.
  const clamped = Math.max(0, Math.min(100, pct));
  const dash = (clamped / 100) * circ;
  const angle = (clamped / 100) * 2 * Math.PI;
  const markerX = size / 2 + r * Math.cos(angle);
  const markerY = size / 2 + r * Math.sin(angle);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <span aria-hidden className="pointer-events-none absolute inset-[7px] rounded-full border border-dashed"
        style={{ borderColor: monthInk.hairline }} />
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={targetRingStops[0]} />
            <stop offset="0.3" stopColor={targetRingStops[1]} />
            <stop offset="0.62" stopColor={targetRingStops[2]} />
            <stop offset="100%" stopColor={targetRingStops[3]} />
          </linearGradient>
          <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={monthInk.track} strokeWidth={stroke} />

        <m.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${gradId})`}
          strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circ}
          filter={`url(#${glowId})`}
          initial={{ strokeDashoffset: reduce ? circ - dash : circ }}
          animate={{ strokeDashoffset: circ - dash }}
          transition={{ duration: reduce ? 0 : 1.2, ease: EASE }}
        />
        {clamped > 0 && (
          <circle cx={markerX} cy={markerY} r={5} fill="white" stroke={colour} strokeWidth={2.5} />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular-nums font-[900] leading-none"
          style={{
            color: monthInk.primary,
            letterSpacing: '-0.04em',
            // Steps down so 2000% fits the same ring 40% sits in, rather than
            // overflowing it or being truncated.
            fontSize: pct >= 1000 ? 22 : pct >= 100 ? 26 : 31,
          }}>
          {Math.round(pct)}%
        </span>
        <span className="mt-1 text-[12px] font-[800] uppercase tracking-[0.13em]"
          style={{ color: monthInk.muted }}>
          of target
        </span>
      </div>
    </div>
  );
}

function MonthlyTarget() {
  const reduce = useReducedMotion();
  const t = useAsync<RevenueTargetData>(
    (signal) => http<{ data: RevenueTargetData }>('/api/reports/revenue-target', { signal })
      .then((r) => r.data),
    [],
  );

  const daysLeft = daysLeftInMonth();
  const totalDays = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
  }, []);
  const month = useMemo(
    () => new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    [],
  );

  const data = t.data;
  const pct = data?.pct ?? 0;
  const tone = useMemo(() => targetTone(pct, daysLeft, totalDays), [pct, daysLeft, totalDays]);

  if (t.loading) {
    return (
      <Glass className="p-4 sm:p-5" style={monthSurface}>
        <div className="flex items-center gap-4">
          <Skel w="w-[136px]" h="h-[136px]" r="rounded-full" />
          <div className="flex-1 space-y-2.5">
            <Skel w="w-32" h="h-3" /><Skel w="w-40" h="h-6" /><Skel w="w-28" h="h-3" />
          </div>
        </div>
      </Glass>
    );
  }

  // A failed read is not rendered as a zeroed target. "₹0 of ₹0, behind pace"
  // is a claim about the studio's month, and this card would be making it up.
  if (t.error || !data) return null;

  // No target set yet. Still worth a card — it is the prompt to set one, and
  // for a trainer (can_set false) it explains the blank rather than hiding it.
  if (data.target_amount === null) {
    const card = (
      <Glass className="p-4 sm:p-5" style={monthSurface}>
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
            style={enamelFill('violet')}>
            <Target size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-[820]" style={{ color: monthInk.primary }}>
              No target for {month}
            </p>
            <p className="mt-0.5 text-[12px] leading-[1.5]" style={{ color: monthInk.soft }}>
              {data.can_set
                ? `${fmtINR(data.achieved)} collected so far. Set a target to track the month against it.`
                : `${fmtINR(data.achieved)} collected so far. An admin can set this month's target.`}
            </p>
          </div>
          {data.can_set && <ChevronRight size={16} style={{ color: monthInk.soft }} />}
        </div>
      </Glass>
    );
    return data.can_set ? (
      <Link href="/insights/revenue"
        className="block rounded-[26px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:rounded-[30px]"
        style={{ outlineColor: palette.indigo[300] }}>
        {card}
      </Link>
    ) : card;
  }

  const surplus = data.surplus ?? 0;
  const balance = data.balance ?? 0;
  const beat = pct >= 100;

  return (
    <Link href="/insights/revenue"
      className="block rounded-[26px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:rounded-[30px]"
      style={{ outlineColor: palette.indigo[300] }}>
    <Glass className="relative overflow-hidden p-5 sm:p-6" style={monthSurface}>
      <div className="relative flex items-center gap-4 sm:gap-5">
        <TargetRing pct={pct} colour={tone.ring} />

        <div className="min-w-0 flex-1">
          {/* Four lines, down from six.
              The "Locked" chip and a status chip both went: the ring already
              says how the month is going and what is left is the month, what
              came in, what it was measured against, and whether that is over
              or still to go. */}
          <p className="text-[12px] font-[800] uppercase tracking-[0.16em]"
            style={{ color: monthInk.soft }}>
            {month}
          </p>

          {/* The headline is what came IN, not the percentage — a trainer
              scanning this wants the money, and the ring already carries the
              ratio. Counted up, like every other money figure here. */}
          <p className="mt-1.5 tabular-nums text-[34px] font-[900] leading-none sm:text-[38px]"
            style={{ color: monthInk.primary, letterSpacing: '-0.04em' }}>
            <CountUp value={Number(data.achieved)} format={fmtCompact} reduce={!!reduce} />
          </p>
          <p className="mt-2 text-[12px]" style={{ color: monthInk.soft }}>
            of <span className="font-[800]" style={{ color: monthInk.primary }}>{fmtCompact(data.target_amount)}</span>
            {' · '}{daysLeft} day{daysLeft === 1 ? '' : 's'} left
          </p>

          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-[6px] text-[12px] font-[850] tabular-nums"
            style={{
              background: monthInk.track,
              color: monthInk.primary,
              boxShadow: `inset 0 0 0 1px ${monthInk.hairline}`,
            }}>
            {beat ? <PartyPopper size={12} /> : <TrendingUp size={12} />}
            {beat ? `${fmtCompact(surplus)} over` : `${fmtCompact(balance)} to go`}
          </span>
        </div>

        <ChevronRight size={17} className="hidden shrink-0 sm:block" style={{ color: monthInk.soft }} />
      </div>
    </Glass>
    </Link>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function SkeletonDash() {
  return (
    <div className="space-y-4">
      <Glass className="p-4"><div className="flex items-center gap-3"><Skel w="w-16" h="h-16" r="rounded-[16px]" /><div className="flex-1 space-y-2"><Skel w="w-32" h="h-5" /><Skel w="w-48" h="h-3" /></div></div></Glass>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <Glass key={i} className="p-3.5 space-y-2.5">
            <div className="flex justify-between"><Skel w="w-8" h="h-8" r="rounded-[10px]" /><Skel w="w-9" h="h-4" r="rounded-full" /></div>
            <Skel h="h-2.5" w="w-16" /><Skel h="h-6" w="w-3/4" /><Skel h="h-6" r="rounded-lg" />
          </Glass>
        ))}
      </div>
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function PtOsDashboard() {
  const { user } = useAuth();
  const dash = useAsync<DashData>(
    (signal) => http<{ data: DashData }>('/api/pt-os/dashboard', { signal }).then(r => r.data),
    [],
  );
  const ops = useAsync<OpsData>(
    (signal) => http<{ data: OpsData }>('/api/pt-os/dashboard/ops', { signal }).then(r => r.data),
    [],
  );
  // Birthdays are their own read: the dashboard summary has no notion of a
  // date of birth, and the AI Coach needs the names and mobiles, not a count.
  const birthdays = useAsync<{ data: CoachBirthday[] }>(
    (signal) => http<{ data: CoachBirthday[] }>('/api/pt-os/clients/birthdays', { signal }),
    [],
  );
  // One read, three consumers. Today's Sessions must not say "All done" while
  // a submitted member workout is waiting, and both coach cards rank the same
  // queue — so it is fetched once here rather than per card.
  const reviews = useAsync<{ data: WorkoutPendingReview[] }>(
    (signal) => http<{ data: WorkoutPendingReview[] }>('/api/pt-os/workout-log/pending-review', { signal }),
    [],
  );
  // One read, two consumers: the header and Today's Sessions. The server
  // orders the day; both screens render the same first row from it.
  const roster = useAsync<TodayRoster>(
    (signal) => http<{ data: TodayRoster }>('/api/pt-os/workout-log/today', { signal })
      .then((r) => r.data),
    [],
  );

  // The Consent Signed KPI was the only consumer of /api/pt-os/informed-consent
  // here, so the request went with the card rather than being left to load a
  // list nothing reads. The consent screens fetch it themselves.
  const d = dash.data;
  const o = ops.data;
  const coach = user?.name?.split(' ')[0] || 'Coach';
  const studioName = user?.organization_name || 'PT Studio';

  // Array.isArray, not `?? []`: the nullish default only catches
  // undefined, so anything ELSE this endpoint yields — an object,
  // an error envelope, a string — passes through to
  // buildCoachInsights, which calls .filter on it and takes the
  // whole dashboard to its error boundary. One malformed list
  // should cost these cards, not the entire screen. Seen for real:
  // device-check's fixture table matched `birthdays` as a client
  // id and served a single client object, and every dashboard run
  // in that harness rendered "Something went wrong".
  const birthdayList = Array.isArray(birthdays.data?.data) ? birthdays.data.data : [];
  const pendingReviews = useMemo(
    () => (Array.isArray(reviews.data?.data) ? reviews.data.data : []),
    [reviews.data],
  );
  const founderNumber = useFounder();

  // Destructured so the callback depends on the stable refetch functions
  // rather than the state objects, which are new on every render.
  const { refetch: refetchDash } = dash;
  const { refetch: refetchOps } = ops;
  const { refetch: refetchReviews } = reviews;
  const { refetch: refetchRoster } = roster;

  const refreshAll = useCallback(async () => {
    await Promise.all([refetchDash(), refetchOps(), refetchReviews(), refetchRoster()]);
  }, [refetchDash, refetchOps, refetchReviews, refetchRoster]);

  /**
   * Keep the numbers current without a reload.
   *
   * Today's Revenue changes while somebody is looking at it — a payment taken
   * at the front desk should appear here, and pull-to-refresh is not an answer
   * on a screen left open on a desk.
   *
   * Only while the tab is visible, and immediately on becoming visible again.
   * A background tab polling every minute is a request per minute per open tab
   * that nobody will read, and the first thing you want on returning to a tab
   * is the current figure, not the one from whenever you left.
   *
   * A minute, not seconds: the underlying figure changes when a human records
   * a payment, and no studio records them faster than that.
   */
  useEffect(() => {
    const REFRESH_MS = 60_000;
    let timer: ReturnType<typeof setInterval> | null = null;
    // Polling does not own an error surface: each refetch stores its error in
    // the hook. `refreshAll` rejects for pull-to-refresh, where the gesture
    // shows the failure; the timer must not leak an unhandled rejection.
    const refresh = () => { void refreshAll().catch(() => { /* error is in state */ }); };

    const start = () => {
      if (timer) return;
      timer = setInterval(refresh, REFRESH_MS);
    };
    const stop = () => {
      if (timer) { clearInterval(timer); timer = null; }
    };
    const onVisibility = () => {
      if (document.hidden) { stop(); return; }
      refresh();
      start();
    };

    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [refreshAll]);

  // The month label travels with the number now, so a hovered bar can say
  // which month it is rather than just how tall it is.
  const revTrend = d?.revenueTrend?.map(x => ({ label: x.label, value: Number(x.revenue) })) ?? [];
  const revMoM   = momPct(d?.revenueTrend, 'revenue');

  // A snapshot of who currently holds a package — NOT retention, and not a
  // renewal rate: neither this nor any figure derived from it knows whether a
  // client whose package ENDED came back. TRUE renewal conversion
  // (renewed_of_cohort / expired_cohort) is canonical in /api/insights/renewals
  // and rendered on /insights/renewal. Never re-derive it from these two counts.
  const activeSharePct = d && (d.active_pt_clients + d.expired_clients) > 0
    ? (d.active_pt_clients / (d.active_pt_clients + d.expired_clients)) * 100 : null;

  // A studio with no active and no expired clients is on its first run, not
  // having a bad month. It gets the setup card instead of money/renewal/session
  // cards that can only say zero. A pending client has not become an active
  // term yet, so it lands here too; the card's second line sends that trainer
  // to Clients to finish the enrolment rather than telling them to add again.
  const noClientsYet = d?.active_pt_clients === 0 && d?.expired_clients === 0;
  // A pending client can still have a session booked before the PT term starts.
  // Keep Today in that case; otherwise a first-run studio sees the setup card
  // instead of an empty "Nobody is in today" directly under it. A cancelled
  // booking is not work, and the roster excludes it too.
  const hasTodayWork =
    (o?.today_sessions?.some((s) => s.status !== 'cancelled') ?? false)
    || (o?.today_unscheduled?.length ?? 0) > 0
    // The third source: a client whose enrolment days include today. Without
    // this a pending client with no booking and no programme could hide the
    // day behind the setup card it is already on.
    || (o?.today_enrolled?.length ?? 0) > 0;
  const firstRun = noClientsYet && !hasTodayWork;

  return (
    <>
      {/* Ambient color wash — fixed so it doesn't scroll.
          Rosé, sky and a little gold at the top: the glass top bar needs
          something coloured underneath it to read as glass at all. Fades out
          well before the first card. Negative z-index keeps it under the
          shell's in-flow siblings (TrialBanner, auth prompts); at 0 it paints
          over them and leaves an empty band above the hero. */}
      <div aria-hidden className="pointer-events-none fixed inset-0" style={{ zIndex: -1 }}>
        <div className="absolute inset-0" style={{ background: canvasBackground }} />
      </div>

      {/* Scroll container — pb accounts for mobile bottom nav (h-16=64px) + safe area.
          lg:pb-28 is not dock space any more; page-shell.test.ts pins this
          container to PageContainer's classes character for character, so
          changing the shared bottom padding is its own decision.
          The ambient wash above stays outside PullToRefresh: it is position:fixed,
          which breaks once an ancestor gets a transform. */}
      <PullToRefresh onRefresh={refreshAll}>
      <div className="relative mx-auto w-full max-w-7xl pt-1 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:pb-28 space-y-3.5 sm:space-y-4"
        style={{
          zIndex: 1,
          // This screen's cards read neutral rather than rosé — the 21st half
          // of the mix. The values are theme-agnostic (slate alpha, not ink
          // alpha): the glass cards are always white, while the KPI tiles
          // still follow --bg-card, which is navy in the dark theme. Scoped
          // to this page; the rest of the app keeps its Pulse tokens.
          ['--border' as string]: glassVars['--border'],
          ['--border-2' as string]: glassVars['--border-2'],
          ['--bg-subtle' as string]: glassVars['--bg-subtle'],
        }}>

        {dash.loading && !d && <SkeletonDash />}

        {/* A failed read used to render NOTHING. The skeleton above is gated
            on `loading` and the content below on `d`, so an API failure left
            both false and the content area went permanently blank — no
            message, no retry, indistinguishable from a studio with no data,
            on the screen every admin lands on after login. Logged as Critical
            #3 in DASHBOARD-AUDIT.md. The trainer dashboard has had this
            branch all along; this is the same one.

            Gated on `!d` as well as `error` so a failed background refresh
            never replaces figures that are already on screen with an alarm —
            the poll runs every 60s, and a single blip should not blank a
            dashboard somebody is reading. */}
        {dash.error && !d && (
          <DashboardError onRetry={refreshAll} retrying={dash.loading} />
        )}

        {d && (
          <>
            {/* 1 — Hero header */}
            <HeroHeader coach={coach} studioName={studioName} founderNumber={founderNumber} />

            {/* 1.5 — First run. A studio with no active or expired clients
                is not a dashboard of zeros; it is a setup screen. This sits
                above Today so the first thing a new trainer reads is the next
                step, not an empty roster. `firstRun` still yields to a booked
                session for a pending client: real work outranks onboarding. */}
            {firstRun && <NewStudioCard setup={d.setup} />}

            {/* 2 — The day, then the month. The day owns the wide column and
                the month sits beside it from xl; on a phone the same order
                stacks. Before this the page was one 1140px column at every
                width, so the month target and money sat below three screens of
                content on a laptop and the right half of the page was empty.
                xl, not lg: at 1024 the sidebar leaves ~760px, and a 7/12
                column is too narrow for a session row. */}
            {!firstRun && (
              <div className={cn('grid grid-cols-1 gap-3.5 sm:gap-4 xl:items-start', !noClientsYet && 'xl:grid-cols-12')}>
                {/* grid-cols-1 above is load-bearing below xl: a bare `grid`
                    gets one auto track, which sizes to the widest card's
                    min-content (~448px) and pushes the column past a 390px
                    screen, where the shell clips it. minmax(0,1fr) pins the
                    track to the viewport and the cards truncate inside. */}
                <div className={cn('space-y-3.5 sm:space-y-4', !noClientsYet && 'xl:col-span-7')}>
                  {/* Today's sessions. First card under the header: it is the
                      only section whose answer changes what happens in the
                      next hour, and the widest information on the page
                      (client, programme, time, state) belongs in the wide
                      column.

                      No SectionLabel here. "TODAY" sat directly above a card
                      whose own header reads "Today's Sessions" — the label
                      said the word twice and cost 23px to do it. */}
                  <TodaySchedule
                    pendingReviews={pendingReviews}
                    reviewsSettled={reviews.hasResolved}
                    reviewsFailed={!!reviews.error && !reviews.data}
                    roster={roster}
                  />

                  {/* Clients not cleared to train. Next to today's sessions
                      because that is when it matters: before someone is
                      trained. */}
                  <ScreeningGaps />

                  {/* Do this next. The single highest-ranked result of the same
                      prioritisation the AI Coach board runs, promoted to its
                      own card with the actions the board keeps one tap deep.
                      Placed with the schedule because both answer "what happens
                      next" — one is what is booked, this is what should be. It
                      derives from data already on this screen; no request of
                      its own. */}
                  <NextBestActionCard d={d} ops={o} birthdays={birthdayList} studioName={studioName} reviews={pendingReviews} />

                  {/* Client signals. The one list on this screen that changes
                      what a trainer does in the next hour: who stopped coming,
                      who is paying but absent. A failed check says so in place
                      rather than rendering an empty, reassuring list.

                      Withheld on a first run: the sweep can only answer "no
                      clients on the roster yet", which the setup card already
                      said. */}
                  <RosterSignalsCard />
                </div>

                {!noClientsYet && (
                  <div className="space-y-3.5 sm:space-y-4 xl:col-span-5">
                    {/* This Month, then Key Metrics. One block: the target
                        frames the revenue figure, and the three tiles answer
                        what the month has actually done. */}
                    <div>
                      <SectionLabel icon={<Target size={10} />} tone={palette.amber[700]}>This Month</SectionLabel>
                      <MonthlyTarget />

                      <div className="mt-3">
                        <SectionLabel icon={<Gauge size={10} />} tone={palette.indigo[500]}>Key Metrics</SectionLabel>
                        {/* Two up on a phone for Revenue and Active Share, with
                            Active Clients spanning the row above them; three
                            across from lg. The old grid-cols-2 lg:grid-cols-3
                            left the third card orphaned on its own mobile row. */}
                        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                          {/* No sparkline and no percentage. The only series
                              this endpoint carries is revenue, and revenue is
                              not a client count — putting it here is what made
                              this card claim revenue's growth as its own. A
                              number with nothing under it is the honest
                              render. */}
                          <StatCard icon={<Users size={17} />} label="Active Clients" value={d.active_pt_clients.toLocaleString()}
                            sub={`${d.expired_clients} expired`} delay={0} href="/pt-os/clients?status=active"
                            tone={kpiTone.rose}
                            className="col-span-2 aspect-auto lg:col-span-1" />
                          <StatCard icon={<Wallet size={17} />} label="PT Revenue" value={fmtCompact(d.total_monthly_pt_revenue)}
                            sub="this month" delay={0.05} href="/insights/revenue" trend={revTrend} pct={revMoM} format={fmtINR}
                            tone={kpiTone.amber} />
                          {/* The Commission card (coach payouts) went with the
                              multi-coach model; a studio is one trainer, so
                              there is no one to pay. */}
                          <StatCard icon={<Gauge size={17} />} label="Active Share" value={activeSharePct !== null ? `${activeSharePct.toFixed(0)}%` : '—'}
                            sub={`${d.active_pt_clients} of ${d.active_pt_clients + d.expired_clients} still active · true renewal on Insights`} delay={0.15} href="/insights/renewal"
                            tone={kpiTone.mint} />
                        </div>
                      </div>
                    </div>

                    {/* Renewals due. Full width of the month column: a name,
                        a term and a phone number need the room. */}
                    <RenewalsDueCard ops={o} loading={ops.loading}
                      failed={!!ops.error && !ops.data}
                      onRetry={() => refetchQuietly(ops)} />

                    {/* Today's Revenue. Was "Revenue Intelligence": this
                        month, a linear-regression projection, average per
                        client, six-month total. All true and none of it
                        answerable — you could read it for a minute and still
                        not know whether to pick up the phone. This asks the
                        question the day actually has: what came in, what is
                        still out, who do I call. */}
                    <div>
                      <SectionLabel icon={<IndianRupee size={10} />} tone={palette.emerald[700]}>Money</SectionLabel>
                      <TodayRevenue d={d} loading={dash.loading} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 4 — The secondary board. AI Coach, Progress Radar, session
                history and the onboarding quick-action strip are useful, but
                they are not what the trainer needs in the next hour. One
                native disclosure keeps the page opening on the day.

                Screening is deliberately NOT in here. The Disclosure rule is
                that a warning never hides, and a client who is not cleared to
                train is exactly that. It renders nothing when everyone is
                clear, so it costs no space in the normal case. */}
            <Disclosure lazy summary="More today" className="px-1 [&>summary]:min-h-[44px]">
              <div className="space-y-4 text-[13px] leading-normal">
                <MobileQuickActions />

                {/* The AI Coach board keeps the remainder of the same ranking
                    Do this next promoted the top of: excludeTop means one
                    action never prints twice. */}
                <AICoach d={d} ops={o}
                  birthdays={birthdayList}
                  studioName={studioName}
                  reviews={pendingReviews}
                  opsFailed={!!ops.error && !ops.data}
                  excludeTop />

                {/* Progress Radar. Where the seven measured categories stand
                    for the studio's most recently measured client. It reads
                    its own endpoints and fails soft: a broken response removes
                    the card, not the screen. */}
                <ProgressRadarCard />

                {!noClientsYet && (
                  <div>
                    <SectionLabel icon={<Dumbbell size={10} />} tone={palette.emerald[700]}>Sessions</SectionLabel>
                    <SessionActivityCard ops={o} loading={ops.loading} />
                  </div>
                )}
              </div>
            </Disclosure>
          </>
        )}
      </div>
      </PullToRefresh>
    </>
  );
}
