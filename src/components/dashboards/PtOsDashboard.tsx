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

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import ClientAvatar from '@/components/pt-os/ClientAvatar';
import { PullToRefresh } from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { cn } from '@/components/ui/cn';
import {
  heroOnyxBackground, heroOnyxCoinShadow, heroOnyxCoinShadowSmall, heroOnyxCrest,
  heroOnyxDiamond, heroOnyxDiamondShadow, heroOnyxShadow, heroOnyxWordmark,
  heroOnyxWordmarkFilter, heroOnyxWordmarkFilterSmall,
} from '@/components/ui/heroTheme';
import { palette, identity, rgba } from '@/lib/palette';
import {
  buildCoachInsights, reachable, whatsappLink, telLink,
  type CoachBirthday, type CoachReview, type Urgency,
} from '@/lib/coach-insights';
import {
  Users, Wallet,
  ChevronRight, Sparkles, ArrowUpRight, ArrowDownRight, Activity,
  UserPlus, CalendarPlus,
  ShieldCheck, Target, Gauge, Crown,
  CalendarClock, CheckCircle2,
  FileSignature, HeartPulse, Apple, PersonStanding, MessageCircle, Phone,
  AlertTriangle, Clock, IndianRupee,
  Accessibility, Dumbbell, MessagesSquare,
  PartyPopper, TrendingUp, ClipboardCheck,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { refetchQuietly, useAsync, type AsyncState } from '@/lib/use-async';
import { DashboardError } from '@/components/dashboards/primitives';
import NextBestActionCard from '@/components/dashboards/cockpit/NextBestActionCard';
import RosterSignalsCard from '@/components/pt-os/RosterSignalsCard';
import ProgressRadarCard from '@/components/dashboards/cockpit/ProgressRadarCard';
import { useAuth } from '@/lib/auth-context';
import http from '@/lib/http';
import dynamic from 'next/dynamic';
import { fmtDate, fmtTime12 } from '@/lib/format';
import type { TodayClient, TodayRoster, WorkoutPendingReview } from '@/lib/api';
import { programmeNote } from '@/lib/today-notes';
import { gapChips, gapHref, sortGaps, type ScreeningGapsResponse } from '@/lib/screening-gaps';
import { gradient, ringStops, ringTrack, rowTones, todayMark, type RowTone } from '@/components/dashboards/todayTheme';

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

// ─── Design tokens ─────────────────────────────────────────────────────────────
/** The house easing curve, already used inline throughout this file. */
const EASE = [0.16, 1, 0.3, 1] as const;
/** A link that can carry the dashboard's entrance motion. */
const MotionLink = m.create(Link);

// Named for what the colour means, not what hue it is. The old keys were
// maroon/crimson/purple/rose/cyan, which stopped being useful the moment five
// of them resolved to the same blue.
const C = {
  // Indigo, not the logo blue: the mark keeps #A33757, the app's action colour
  // is the indigo ramp. Every accent on this page reads this one value.
  primary:    palette.indigo[500],
  success:    palette.emerald[500],
  successText: palette.emerald[700],
  warning:    palette.amber[500],
  warningText: palette.amber[700],
  danger:     palette.red[600],
  ink:        palette.gray[900],
  // gray[600], not 500 at 85% alpha: the old value measured ~3.5:1 on the
  // card surface, below AA for the 10–12px labels it is used on.
  muted:      palette.gray[600],
};

// Trainers are told apart, not judged — so this walks the non-semantic ramp
// rather than handing someone the "overdue" red.
const TRAINER_COLORS = identity;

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
function fmtINR(n: number | string | null | undefined) {
  return '₹' + Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}
function fmtCompact(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  if (v >= 1e7) return '₹' + (v / 1e7).toFixed(2).replace(/\.00$/, '') + 'Cr';
  if (v >= 1e5) return '₹' + (v / 1e5).toFixed(2).replace(/\.00$/, '') + 'L';
  if (v >= 1e3) return '₹' + (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return fmtINR(v);
}
/** Minutes since midnight, for comparing a slot against the clock. */
function minutesOf(t: string | null): number | null {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return Number.isNaN(h) || Number.isNaN(m) ? null : h * 60 + m;
}
function momPct(trend: DashData['revenueTrend'] | undefined, key: 'revenue' | 'incentives'): number | null {
  if (!trend || trend.length < 2) return null;
  const prev = Number(trend[trend.length - 2]?.[key] ?? 0);
  const curr = Number(trend[trend.length - 1]?.[key] ?? 0);
  if (prev === 0) return null;
  return ((curr - prev) / prev) * 100;
}
function greeting() {
  const h = new Date().getHours();
  if (h < 5)  return 'Night owl';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Working late';
}

// ─── Primitives ────────────────────────────────────────────────────────────────
/**
 * Month-on-month change.
 *
 * Green-or-red ink on the soft tint of the same family. Both are the text-safe
 * tokens, so the pill reads on the card surface in either theme; the arrow
 * carries the direction as a shape as well as a colour.
 */
function TrendBadge({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  const up = pct >= 0;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-[750] tabular-nums"
      style={{
        background: up ? 'var(--success-soft)' : 'var(--danger-soft)',
        color: up ? 'var(--success-text)' : 'var(--danger-text)',
      }}>
      {up ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}{Math.abs(pct).toFixed(0)}%
    </span>
  );
}

function Glass({ children, className = '', style, onClick, wash }: {
  children: React.ReactNode; className?: string; style?: React.CSSProperties;
  /** The card's family colour, as a soft wash. Colour here is temperature,
   *  not emphasis: the tint stays light enough for the fixed dark ink. */
  wash?: string;
  /** Makes the whole surface a pointer target. Deliberately NOT given a
   *  button role: these cards contain their own buttons, and a button
   *  inside a button is invalid and unreachable by keyboard. Anything
   *  offered this way is also reachable from a real control inside the
   *  card — see TodayRevenue, where the card and its Collected half go to
   *  the same place.
   *
   *  `data-a11y-exempt` is the per-element form of the marker
   *  keyboard-access.test.ts reads. It is on this element, not the file, so
   *  a new click-only surface elsewhere still fails the scan. */
  onClick?: () => void;
}) {
  return (
    <div className={`rounded-[18px] ${className}`}
      onClick={onClick}
      data-a11y-exempt="function is reachable from an inner control"
      style={{
        // shortcut: the dashboard body stays a light island in dark mode.
        // Descendants must use the fixed C.ink/C.muted values, not theme
        // text tokens (cream on white is invisible). Convert to --bg-card
        // with a full theme-aware pass before giving this screen a dark card
        // treatment.
        backgroundColor: palette.gray[0],
        // The family colour IS the surface, not a hint over white. A corner
        // bloom plus a diagonal wash keeps it pastel (and the dark ink AA)
        // while reading as a genuinely coloured card at a glance.
        backgroundImage: wash
          ? `radial-gradient(125% 120% at 6% -18%, ${rgba(wash, 0.14)} 0%, transparent 58%), linear-gradient(156deg, ${rgba(wash, 0.19)} 0%, ${rgba(wash, 0.11)} 52%, ${rgba(wash, 0.06)} 100%)`
          : undefined,
        // Neutral hairline, one soft ambient shadow, one top sheen: the 21st
        // card. A washed card takes a hairline of its own colour instead.
        border: wash ? `1px solid ${rgba(wash, 0.30)}` : '1px solid rgba(15,23,42,0.08)',
        boxShadow: wash
          ? `0 1px 2px rgba(15,23,42,0.04), 0 18px 40px -30px ${rgba(wash, 0.6)}, inset 0 1px 0 rgba(255,255,255,0.9)`
          : '0 1px 2px rgba(15,23,42,0.04), 0 14px 34px -30px rgba(15,23,42,0.45), inset 0 1px 0 rgba(255,255,255,0.9)',
        ...style,
      }}>
      {children}
    </div>
  );
}

function SectionLabel({ children, icon, tone = C.primary }: {
  children: React.ReactNode; icon?: React.ReactNode;
  /** The section's family colour, 600+ so the 12px glyph clears AA on white. */
  tone?: string;
}) {
  // A quiet overline, not a second headline: the cards below already carry
  // 18px titles, and two display sizes this close competed instead of
  // grouping. Inter, because 21st section labels are neutral UI text.
  return (
    <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[12px] font-[750] uppercase tracking-[0.14em]"
      // Token, not C.muted: these labels sit on the canvas, which is dark in
      // the dark theme. A fixed slate would disappear there.
      style={{ color: 'var(--text-muted)' }}>
      {icon && (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] [&>svg]:h-3 [&>svg]:w-3"
          style={{ background: rgba(tone, 0.13), color: tone }} aria-hidden>
          {icon}
        </span>
      )}
      {children}
    </h2>
  );
}

function Skel({ w = 'w-full', h = 'h-4', r = 'rounded-xl' }: { w?: string; h?: string; r?: string }) {
  return <div className={`${w} ${h} ${r} animate-pulse`} style={{ background: 'rgba(163,55,87,0.08)' }} />;
}

/**
 * First run, not a dashboard of zeros.
 *
 * `active_pt_clients` only counts clients whose PT term has started, and
 * `expired_clients` only counts finished terms. A studio with neither has no
 * money, renewal or session history to show yet, so the zero-value cards are
 * withheld and this checklist takes their place.
 *
 * The three steps are derived, not decorative. The dashboard returns how many
 * clients have finished each one (`setup`), so the card can say "intake done"
 * instead of repeating the same three instructions forever. When all three
 * are done it stops being a checklist and points at the one thing left:
 * enrolling the client in PT, which is what makes the numbers appear.
 *
 * `setup` is absent on an older backend and on a studio that already has an
 * active or expired term; both fall back to all-zero, i.e. the first step.
 */
function NewStudioCard({ setup }: { setup?: SetupProgress | null }) {
  const added = (setup?.clients_added ?? 0) > 0;
  const intake = (setup?.intake_complete ?? 0) > 0;
  const plan = (setup?.plan_assigned ?? 0) > 0;
  const done = [added, intake, plan];
  const doneCount = done.filter(Boolean).length;
  const complete = doneCount === 3;

  const steps = [
    {
      icon: UserPlus, title: 'Add the client', body: 'Name, contact and the basics.',
      href: '/pt-os/new-client', done: added,
    },
    {
      icon: ClipboardCheck, title: 'Complete the intake', body: 'Consent, PAR-Q and goals.',
      href: '/pt-os/clients?status=pending', done: intake,
    },
    {
      icon: Dumbbell, title: 'Build and assign a plan', body: 'Start from a template or the builder.',
      href: '/pt-os/workout-plans', done: plan,
    },
  ];

  return (
    <Glass className="overflow-hidden p-5 sm:p-6" wash={C.primary}>
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white"
          style={{
            background: complete
              ? `linear-gradient(135deg, ${palette.emerald[500]}, ${palette.emerald[600]})`
              : `linear-gradient(135deg, ${palette.indigo[500]}, ${palette.indigo[600]})`,
            boxShadow: `0 8px 18px ${rgba(complete ? palette.emerald[500] : palette.indigo[500], 0.28)}`,
          }}>
          {complete ? <CheckCircle2 size={18} /> : <Sparkles size={18} />}
        </span>
        <div className="min-w-0">
          <h3 className="text-[16px] font-[820] tracking-[-0.02em]" style={{ color: C.ink }}>
            {complete ? 'Setup complete' : 'No active clients yet'}
          </h3>
          <p className="mt-1 text-[12.5px] leading-[1.55]" style={{ color: C.muted }}>
            {complete
              ? 'Intake and the plan are done. Enrol the client in PT to activate their term — the dashboard fills in from there.'
              : 'Add your first client and the dashboard fills in as you go. Already added someone? Open Clients to finish their enrolment.'}
          </p>
          {!complete && (
            <p className="mt-1.5 text-[11px] font-[700] tabular-nums" style={{ color: C.primary }}>
              {doneCount} of 3 done
            </p>
          )}
        </div>
      </div>

      {!complete && (
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title}>
              <Link href={s.href}
                className="flex h-full items-start gap-2.5 rounded-[14px] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]"
                style={{
                  background: s.done ? 'rgba(16,185,129,0.10)' : 'rgba(15,23,42,0.04)',
                  border: '1px solid rgba(15,23,42,0.10)',
                }}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]"
                  style={{
                    background: s.done ? rgba(palette.emerald[500], 0.14) : rgba(C.primary, 0.10),
                    color: s.done ? palette.emerald[600] : C.primary,
                  }}>
                  {s.done ? <CheckCircle2 size={14} /> : <s.icon size={14} />}
                </span>
                <div className="min-w-0">
                  <p className="text-[11.5px] font-[750]" style={{ color: C.ink }}>
                    {s.done ? s.title : `${i + 1}. ${s.title}`}
                    {s.done && <span className="sr-only"> — done</span>}
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-[1.45]" style={{ color: C.muted }}>{s.body}</p>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {complete ? (
          <Link href="/pt-os/clients?status=pending"
            className="inline-flex h-[44px] items-center gap-1.5 rounded-full px-5 text-[13px] font-[750] text-white transition-transform active:scale-[0.98]"
            style={{
              background: `linear-gradient(135deg, ${palette.emerald[500]}, ${palette.emerald[600]})`,
              boxShadow: `0 8px 18px ${rgba(palette.emerald[500], 0.28)}`,
            }}>
            <CheckCircle2 size={15} /> Enrol in PT
          </Link>
        ) : (
          <Link href={added ? '/pt-os/clients?status=pending' : '/pt-os/new-client'}
            className="inline-flex h-[44px] items-center gap-1.5 rounded-full px-5 text-[13px] font-[750] text-white transition-transform active:scale-[0.98]"
            style={{
              background: `linear-gradient(135deg, ${palette.indigo[500]}, ${palette.indigo[600]})`,
              boxShadow: `0 8px 18px ${rgba(palette.indigo[500], 0.28)}`,
            }}>
            {added ? <><ClipboardCheck size={15} /> Finish enrolment</> : <><UserPlus size={15} /> Add your first client</>}
          </Link>
        )}
        {!added && (
          <Link href="/pt-os/clients"
            className="inline-flex h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-[700]"
            style={{ background: 'rgba(15,23,42,0.05)', color: C.ink, border: '1px solid rgba(15,23,42,0.10)' }}>
            Open Clients <ChevronRight size={14} />
          </Link>
        )}
      </div>
    </Glass>
  );
}

// ─── Section 1 — Hero header ──────────────────────────────────────────────────
// The dashboard's onyx black-card billboard, V2 (Levitation · Deep Relief):
// a floating onyx slab with engraved champagne guilloché arcs, a raised
// double frame, recessed halo and medallion, and the app's own display font
// (Bricolage Grotesque 800) extruded in gold foil and tilted back in
// perspective. ~150px on a phone, ~218px on desktop. Everything under it is
// the compact working day. It is the one hero that leaves the shared plum
// slab — PageHero and the client profile keep that — so its paint lives in
// heroTheme.ts beside the shared hero tokens.
function HeroHeader({ coach, studioName }: { coach: string; studioName: string }) {
  const now = new Date();
  // One date format on the screen: the weekday for orientation, then the
  // app's DD-MM-YYYY.
  const weekday = now.toLocaleDateString('en-IN', { weekday: 'long' });

  return (
    <m.div
      initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className="relative isolate overflow-hidden rounded-[20px] sm:rounded-[24px]"
      style={{
        background: heroOnyxBackground,
        boxShadow: heroOnyxShadow,
      }}
    >
      {/* Floating onyx slab: engraved guilloché arcs, a diagonal sheen, grain,
          a recessed inner plate and two champagne hairline frames. `isolate`
          on the root keeps the grain's overlay blend inside the card. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <span
          className="absolute inset-0"
          style={{
            opacity: 0.95,
            backgroundImage:
              'repeating-radial-gradient(ellipse at 50% 140%, transparent 0 10px, rgba(0,0,0,0.52) 10px 11px, rgba(222,188,134,0.11) 11px 12px, transparent 12px 14px)',
            WebkitMaskImage: 'radial-gradient(115% 130% at 50% 0%, black 6%, transparent 78%)',
            maskImage: 'radial-gradient(115% 130% at 50% 0%, black 6%, transparent 78%)',
          }}
        />
        <span
          className="hero-spec"
          style={{
            background:
              'linear-gradient(108deg, transparent 28%, rgba(255,244,224,0.15) 41%, rgba(255,255,255,0.03) 46%, transparent 56%)',
            opacity: 1,
          }}
        />
        <span className="hero-grain" style={{ opacity: 0.1 }} />
        <span
          className="absolute inset-[17px] rounded-[13px] border"
          style={{
            borderColor: 'rgba(236,211,173,0.13)',
            boxShadow: 'inset 0 2px 9px rgba(0,0,0,0.46), inset 0 -1px 0 rgba(255,240,215,0.16)',
          }}
        />
        <span
          className="absolute inset-[8px] rounded-[12px] border sm:inset-[10px] sm:rounded-[15px]"
          style={{
            borderColor: 'rgba(222,188,134,0.38)',
            boxShadow:
              '0 0 0 1px rgba(0,0,0,0.40), 0 1px 0 rgba(0,0,0,0.55),'
              + ' inset 0 0 20px rgba(163,55,87,0.10)',
          }}
        />
        <span
          className="absolute inset-[11px] rounded-[9px] border sm:inset-[14px] sm:rounded-[11px]"
          style={{ borderColor: 'rgba(222,188,134,0.14)' }}
        />
      </div>

      <div className="relative z-10 flex flex-col items-center px-4 pt-[22px] pb-[19px] sm:px-7 sm:pt-8 sm:pb-[27px]">
        <div className="relative mb-3 flex items-center justify-center sm:mb-[17px]">
          <span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-1/2 h-[104px] w-[150px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[150px] sm:w-[210px]"
            style={{
              background:
                'radial-gradient(closest-side, rgba(222,188,134,0.28) 0%, rgba(163,55,87,0.16) 42%, transparent 72%)',
              filter: 'blur(3px)',
            }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-[-6px] rounded-full border sm:inset-[-10px]"
            style={{
              borderColor: 'rgba(236,211,173,0.46)',
              boxShadow:
                '0 2px 0 rgba(0,0,0,0.65), inset 0 2px 4px rgba(0,0,0,0.55),'
                + ' 0 0 22px rgba(214,178,122,0.16)',
            }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-[-10px] rounded-full border sm:inset-[-18px]"
            style={{ borderColor: 'rgba(214,178,122,0.15)' }}
          />
          <div
            className="hero-coin hero-onyx-coin flex h-10 w-10 items-center justify-center rounded-full sm:h-[54px] sm:w-[54px]"
            style={{
              background: heroOnyxCrest,
              ['--coin-shadow-phone' as string]: heroOnyxCoinShadowSmall,
              ['--coin-shadow' as string]: heroOnyxCoinShadow,
            } as React.CSSProperties}
          >
            <Crown
              className="h-[18px] w-[18px] sm:h-6 sm:w-6"
              style={{
                color: palette.amber[900],
                filter:
                  'drop-shadow(0 1px 0 rgba(255,240,215,0.45))'
                  + ' drop-shadow(0 -1px 0 rgba(30,16,4,0.70))',
              }}
            />
          </div>
        </div>

        <p
          className="mb-[5px] flex max-w-full items-center gap-[7px] text-center text-[8px] font-[600] uppercase leading-[1.2] tracking-[0.22em] sm:mb-2 sm:gap-[9px] sm:text-[9.5px] sm:tracking-[0.24em]"
          style={{ color: 'rgba(240,216,178,0.88)', textShadow: '0 1px 1px rgba(0,0,0,0.75)' }}
        >
          <span
            aria-hidden
            className="h-px w-[14px] shrink-0 sm:w-[22px]"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(222,188,134,0.68))' }}
          />
          <span className="truncate">{greeting()} · {coach}</span>
          <span
            aria-hidden
            className="h-px w-[14px] shrink-0 sm:w-[22px]"
            style={{ background: 'linear-gradient(90deg, rgba(222,188,134,0.68), transparent)' }}
          />
        </p>

        <div className="hero-onyx-tilt w-full">
          <h1
            className="hero-onyx-word w-full truncate text-center text-[22px] font-[800] uppercase leading-[1.05] tracking-[0.02em] sm:text-[41px] sm:tracking-[0.015em]"
            style={{
              fontFamily: 'var(--font-bricolage), "Bricolage Grotesque", "Inter", system-ui, sans-serif',
              backgroundImage: heroOnyxWordmark,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              WebkitTextFillColor: 'transparent',
              ['--wm-filter-phone' as string]: heroOnyxWordmarkFilterSmall,
              ['--wm-filter' as string]: heroOnyxWordmarkFilter,
            } as React.CSSProperties}
          >
            {studioName}
          </h1>
        </div>

        <p
          className="mt-[12px] inline-flex items-center gap-[7px] text-center text-[8px] font-[600] uppercase leading-none tracking-[0.14em] sm:mt-[18px] sm:gap-[10px] sm:text-[9.5px] sm:tracking-[0.17em]"
          style={{ color: 'rgba(246,231,203,0.90)', textShadow: '0 1px 1px rgba(0,0,0,0.70)' }}
        >
          <span
            aria-hidden
            className="h-px w-4 shrink-0 sm:w-[26px]"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(222,188,134,0.66))' }}
          />
          <span>{weekday}</span>
          <span aria-hidden className="h-[7px] w-[7px] shrink-0 rotate-45"
            style={{ background: heroOnyxDiamond, boxShadow: heroOnyxDiamondShadow }} />
          <span className="sr-only">·</span>
          <span>{fmtDate(now)}</span>
          <span
            aria-hidden
            className="h-px w-4 shrink-0 sm:w-[26px]"
            style={{ background: 'linear-gradient(90deg, rgba(222,188,134,0.66), transparent)' }}
          />
        </p>
      </div>
    </m.div>
  );
}

/**
 * The quick actions, in the order a trainer actually works through them: take
 * the client on, clear them to train (consent, PAR-Q), hear their history
 * (the interview, the journey's next step), run the general fitness assessment, agree what they are training FOR, then the remaining,
 * more specific assessments.
 *
 * ONE list, rendered by both the mobile strip and the desktop dock. They were
 * two hand-maintained copies, which is precisely how they drift: adding three
 * actions to the visible mobile list and missing the desktop dock entirely is
 * an easy mistake to make and an easy one to miss in review, since only one of
 * the two is on screen at a time.
 *
 * Icons are deliberately distinct per row. On a phone this is a horizontally
 * scrolling strip under 9.5px labels, where the glyph is what gets recognised
 * at a glance — two rows sharing an icon would be a coin flip.
 *
 * `icon` is the component, not an element, so each surface can size it (the
 * strip uses 16, the dock 17).
 *
 * Both surfaces render these as links, not buttons that push a route: a
 * destination is a link, so it can be opened in a new tab, is prefetched, and
 * is announced as one by a screen reader.
 */
export const QUICK_ACTIONS = [
  { label: 'Add Client',           icon: UserPlus,       href: '/pt-os/new-client',           color: C.primary },
  { label: 'Consent',              icon: FileSignature,  href: '/pt-os/informed-consent',     color: C.primary },
  { label: 'PAR-Q',                icon: ShieldCheck,    href: '/pt-os/parq',                 color: C.primary },
  { label: 'Interview',            icon: MessagesSquare, href: '/pt-os/interview',            color: C.primary },
  { label: 'Fitness',              icon: Gauge,          href: '/pt-os/assessment',           color: C.primary },
  { label: 'Goal',                 icon: Target,         href: '/pt-os/goals',                color: C.primary },
  { label: 'Lifestyle',            icon: HeartPulse,     href: '/pt-os/lifestyle-assessment', color: C.primary },
  { label: 'Nutrition',            icon: Apple,          href: '/pt-os/nutrition-assessment', color: C.primary },
  { label: 'Mobility',             icon: PersonStanding, href: '/pt-os/mobility-assessment',  color: C.primary },
  { label: 'Posture',              icon: Accessibility,  href: '/pt-os/posture-assessment',   color: C.primary },
  { label: 'Strength',             icon: Dumbbell,       href: '/pt-os/strength-tracking',    color: C.primary },
] as const;

// ─── Section 1.5 — Not cleared to train ─────────────────────────────────────
//
// Active clients with no completed consent, an incomplete PAR-Q, or a hard
// stop. The screening gate only blocks a client who has no PT term yet; an
// existing one is trained with a warning that lives on their own pages, so
// a gap was found when someone happened to open the client — or not at all.
//
// It flags, it does not block. Hidden when the list is empty, still loading,
// or failed: it is a prompt, and an alarm about a read that failed would be
// a claim about the studio this card cannot back.
const GAPS_SHOWN = 5;

export function ScreeningGaps() {
  const gaps = useAsync<ScreeningGapsResponse>(
    (signal) => http<ScreeningGapsResponse>('/api/pt-os/screening-gaps', { signal }),
    [],
  );
  const rows = useMemo(() => sortGaps(gaps.data?.data ?? []), [gaps.data]);
  if (gaps.loading || gaps.error || rows.length === 0) return null;
  const total = gaps.data?.total ?? rows.length;
  const blocked = rows.filter((g) => g.block).length;
  const tone = blocked ? C.danger : C.warningText;
  const wash = blocked ? C.danger : C.warning;

  return (
    <section aria-labelledby="screening-gaps-title">
      <SectionLabel icon={<ShieldCheck size={10} />} tone={tone}>Screening</SectionLabel>
      <Glass className="p-4 sm:p-5" wash={wash}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
            style={{ background: rgba(tone, 0.12), color: tone }}>
            <AlertTriangle size={17} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="screening-gaps-title" className="text-[14px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>
              {total === 1 ? '1 client is not cleared to train' : `${total} clients are not cleared to train`}
            </h3>
            <p className="mt-0.5 text-[11.5px] leading-[1.5]" style={{ color: C.muted }}>
              {blocked
                ? `${blocked} with a hard stop. Close these before their next session.`
                : 'Missing consent or PAR-Q. Close these before their next session.'}
            </p>
          </div>
        </div>

        <ul className="mt-3 space-y-1.5">
          {rows.slice(0, GAPS_SHOWN).map((g) => (
            <li key={g.client_id}>
              <Link href={gapHref(g)}
                className="flex items-center gap-3 rounded-[14px] px-2.5 py-2 transition hover:bg-[rgba(15,23,42,0.04)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ outlineColor: C.primary }}>
                <ClientAvatar name={g.client_name} photoUrl={g.client_photo} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10.5px] font-[820] text-white"
                  style={{ background: `linear-gradient(135deg, ${C.primary}, ${rgba(C.primary, 0.75)})` }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-[720]" style={{ color: C.ink }}>{g.client_name}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {gapChips(g).map((chip) => {
                      const c = chip.severity === 'danger' ? C.danger : C.warningText;
                      return (
                        <span key={chip.label} className="rounded-full px-2 py-[1px] text-[10px] font-[700]"
                          // Dark text on a tint, not the hue as text: amber on
                          // white is under 3:1, so the colour stays a mark.
                          style={{ background: rgba(c, 0.12), color: C.ink, boxShadow: `inset 0 0 0 1px ${rgba(c, 0.35)}` }}>
                          {chip.label}
                        </span>
                      );
                    })}
                  </span>
                </span>
                <ChevronRight size={15} aria-hidden style={{ color: C.muted }} />
              </Link>
            </li>
          ))}
        </ul>

        {total > GAPS_SHOWN && (
          <Link href="/pt-os/clients"
            className="mt-2 inline-flex items-center gap-1 px-2.5 text-[11.5px] font-[700]" style={{ color: C.primary }}>
            {total - GAPS_SHOWN} more in Clients <ChevronRight size={13} aria-hidden />
          </Link>
        )}
      </Glass>
    </section>
  );
}

// ─── Section 2.5 — Mobile Quick Actions (visible on mobile only) ──────────────
function MobileQuickActions() {
  const actions = QUICK_ACTIONS;
  return (
    <div className="lg:hidden -mx-3 px-3">
      <SectionLabel icon={<Sparkles size={10} />}>Quick Actions</SectionLabel>
      <div className="relative">
      <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-hide">
        {actions.map((a, i) => (
          <m.div key={a.label} className="shrink-0"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.04, duration: 0.3 }}>
          <Link href={a.href}
            className="flex flex-col items-center gap-1.5 rounded-[16px] p-3 transition active:scale-95"
            style={{ background: `${a.color}12`, border: `1px solid ${a.color}22`, minWidth: 72 }}>
            <span className="flex h-10 w-10 items-center justify-center rounded-[13px] text-white"
              style={{ background: `linear-gradient(135deg, ${a.color}, ${a.color}cc)`, boxShadow: `0 4px 12px ${a.color}40` }}>
              <a.icon size={16} />
            </span>
            {/* The theme's ink, not C.ink: this strip sits on the page canvas
                itself, not on a light Glass card, and in dark mode C.ink is
                the canvas colour — the labels were invisible. */}
            <span className="text-[10.5px] font-[680] leading-tight text-center whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
              {a.label}
            </span>
          </Link>
          </m.div>
        ))}
      </div>
        {/* There are eleven tiles in a horizontal strip; without an edge cue
            the last visible one looks like the end of the list. */}
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-7"
          style={{ background: 'linear-gradient(to left, var(--bg-canvas), transparent)' }} />
      </div>
    </div>
  );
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
  tone?: { wash: string; ink: string; chart: string };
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
        'group relative flex aspect-[6/5] cursor-pointer flex-col overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--bg-card)] shadow-[var(--shadow-card)] transition-shadow duration-200 hover:shadow-[var(--shadow-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--action)] lg:aspect-auto lg:min-h-[140px]',
        className,
      )}
      style={tone ? {
        backgroundImage: `radial-gradient(120% 110% at 100% -10%, ${rgba(tone.wash, 0.18)} 0%, transparent 60%), linear-gradient(160deg, ${rgba(tone.wash, 0.20)} 0%, ${rgba(tone.wash, 0.10)} 62%, ${rgba(tone.wash, 0.05)} 100%)`,
        borderColor: rgba(tone.wash, 0.32),
      } : undefined}
    >
      {/* min-h-0 is load-bearing. A flex item defaults to min-height:auto,
          so this block refused to shrink below its own content and pushed
          the foot band out through the bottom of the tile — where
          overflow-hidden sliced the sparkline in half. */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col p-3 sm:p-3.5">
        <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
          <span aria-hidden
            className={`flex shrink-0 items-center justify-center rounded-[7px] [&>svg]:h-[13px] [&>svg]:w-[13px] ${tone ? 'h-6 w-6' : ''}`}
            style={tone ? { background: rgba(tone.wash, 0.20), color: tone.ink } : undefined}>{icon}</span>
          <p className="text-[10.5px] font-[800] uppercase tracking-[0.1em]">{label}</p>
        </div>

        <div className="mt-auto">
          <div className="flex items-end justify-between gap-2">
            <p className="text-[28px] font-[900] leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)] sm:text-[32px]">{value}</p>
            {pct !== undefined && <TrendBadge pct={pct ?? null} />}
          </div>
          {sub && <p className="mt-1 line-clamp-2 text-[10.5px] font-[600] leading-tight text-[var(--text-muted)]">{sub}</p>}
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
          style={{ background: tone ? rgba(tone.wash, 0.10) : 'var(--bg-subtle)' }}>
          {/* Padded clear of the tile's own corner radius. Full-bleed, the
              outermost bar on each side ran into the rounded corner and came
              out as a half-bar with a diagonal bite taken out of it. */}
          <KpiSparkline
            data={trend} color={tone?.chart ?? 'var(--action)'} metric={label} format={format} height={30}
            trackFill={tone ? rgba(tone.wash, 0.22) : 'var(--action-soft)'}
          />
        </div>
      ) : (
        <div data-kpi-foot aria-hidden className="relative z-10 h-[30px] w-full border-t border-[var(--border)]"
          style={{ background: tone ? rgba(tone.wash, 0.10) : 'var(--bg-subtle)' }} />
      )}
    </MotionLink>
  );
}

// ─── Section 5 — Today's Revenue ───────────────────────────────────────────────
//
// This was "Revenue Intelligence": four tiles reading This Month, Projected
// Next, Avg / Client and 6M Collected, with a linear-regression forecast on the
// second one. All true, none of it answerable. You could look at it for a
// minute and still not know whether to pick up the phone.
//
// The question a studio owner actually opens the dashboard with is smaller and
// has a deadline: how much came in today, how much is still out there, and who
// do I call. So the card carries two numbers and a way to act on each.
//
// ── On what "Pending" means ────────────────────────────────────────────────
//
// Total unpaid balance across every client, not "instalments dated today".
// There is no per-day due date in this schema — a balance is simply owed — so
// a figure claiming to be "due today" would be invented. The sub-label says
// how many people it is spread across, which is what makes it actionable, and
// the overdue count is called out separately because "owes you money" and
// "owes you money and their package has already ended" are different
// conversations.
//
// ── Why the numbers count up ───────────────────────────────────────────────
//
// Not decoration: this card re-fetches while you are looking at it, and a
// figure that changes by jumping is a figure you might not notice changed.

/** Counts to `value` on mount and on every change. Respects reduced motion by
 *  landing on the number immediately. */
function CountUp({ value, format, reduce }: {
  value: number;
  format: (n: number) => string;
  reduce: boolean;
}) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const from = fromRef.current;
    fromRef.current = value;
    if (reduce || from === value) { setShown(value); return; }

    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min((now - t0) / 650, 1);
      // easeOutCubic: quick to nearly-there, then settles. A linear ramp on a
      // money figure reads like a slot machine.
      const e = 1 - Math.pow(1 - p, 3);
      setShown(from + (value - from) * e);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);

  return <>{format(Math.round(shown))}</>;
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
 * The month's progress, as a ring on a dark face.
 *
 * ── Why it moved onto navy ────────────────────────────────────────────────
 *
 * It used to be a pale green arc on a near-white card, and the whole section
 * read as a form field rather than as the headline of the screen. The app
 * already owns a premium surface — the navy hero at the top of this same
 * dashboard — and a ring is exactly the kind of mark that only comes alive
 * against a dark ground: the stroke can actually glow, and the track can be a
 * real recess instead of a grey line that disappears.
 *
 * So the tone colour stops tinting an entire card and becomes what it should
 * always have been: the one lit thing on a dark face. Green, amber and red
 * still mean what they meant, and they are far more legible for it.
 */
function TargetRing({ pct, colour, size = 132 }: { pct: number; colour: string; size?: number }) {
  const reduce = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const gradId = `target-ring-${uid}`;
  const glowId = `target-glow-${uid}`;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  // The STROKE clamps — a ring cannot draw past full. The NUMBER does not.
  // The revenue page's ring clamped both, so a studio that collected ₹20,000
  // against a ₹1,000 target read "100% OF TARGET" while the line underneath
  // said ₹20,000 of ₹1,000. The ring is decoration; the figure is the claim.
  const dash = (Math.max(0, Math.min(100, pct)) / 100) * circ;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          {/* Two stops that are genuinely different colours, not two opacities
              of one. The arc runs from a washed tint into the full tone, so it
              reads as lit from one side rather than painted flat. */}
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.gray[0]} stopOpacity={0.92} />
            <stop offset="55%" stopColor={colour} stopOpacity={1} />
            <stop offset="100%" stopColor={colour} stopOpacity={0.85} />
          </linearGradient>
          {/* A real blur, not a drop-shadow: the arc's own light spilling onto
              the navy behind it. This is what a drop-shadow cannot do. */}
          <filter id={glowId} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* The track is a recess in the dark face — light enough to read the
            full circumference against, so the arc always has something to be
            a fraction OF. */}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="rgba(255,255,255,0.10)" strokeWidth={stroke} />

        <m.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${gradId})`}
          strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circ}
          filter={`url(#${glowId})`}
          initial={{ strokeDashoffset: reduce ? circ - dash : circ }}
          animate={{ strokeDashoffset: circ - dash }}
          transition={{ duration: reduce ? 0 : 1.2, ease: EASE }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular-nums font-[900] leading-none text-white"
          style={{
            letterSpacing: '-0.04em',
            textShadow: `0 2px 18px ${colour}80`,
            // Steps down so 2000% fits the same ring 40% sits in, rather than
            // overflowing it or being truncated.
            fontSize: pct >= 1000 ? 23 : pct >= 100 ? 28 : 32,
          }}>
          {Math.round(pct)}%
        </span>
        <span className="mt-1 text-[10.5px] font-[800] uppercase tracking-[0.12em]"
          style={{ color: 'rgba(255,255,255,0.55)' }}>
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
      <Glass className="p-4 sm:p-5" wash={palette.amber[500]}>
        <div className="flex items-center gap-4">
          <Skel w="w-[132px]" h="h-[132px]" r="rounded-full" />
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
      <Glass className="p-4 sm:p-5" wash={palette.amber[500]}>
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
            style={{ background: rgba(C.primary, 0.1), color: C.primary }}>
            <Target size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-[780]" style={{ color: C.ink }}>
              No target for {month}
            </p>
            <p className="mt-0.5 text-[11px] leading-[1.5]" style={{ color: C.muted }}>
              {data.can_set
                ? `${fmtINR(data.achieved)} collected so far. Set a target to track the month against it.`
                : `${fmtINR(data.achieved)} collected so far. An admin can set this month's target.`}
            </p>
          </div>
          {data.can_set && <ChevronRight size={16} style={{ color: C.muted }} />}
        </div>
      </Glass>
    );
    return data.can_set ? (
      <Link href="/insights/revenue"
        className="block rounded-[18px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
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
      className="block rounded-[18px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ outlineColor: palette.indigo[300] }}>
    <Glass
      className="relative overflow-hidden p-5 sm:p-6"
      style={{
        // The dashboard's own hero surface, borrowed deliberately. The month
        // is the headline of this screen and it was dressed as a form field;
        // this is the one card that earns the navy.
        // gray[900] → gray[800] → gray[900], straight off the ramp. The mid
        // stop started as a hand-picked navy that was in no family at all;
        // the palette test caught it, which is what that test is for.
        background:
          `radial-gradient(125% 145% at 12% -10%, ${rgba(tone.ring, 0.42)} 0%, transparent 52%),`
          + `linear-gradient(152deg, ${palette.gray[900]} 0%, ${palette.gray[800]} 46%, ${palette.gray[900]} 100%)`,
        border: '1px solid rgba(255,255,255,0.10)',
        boxShadow:
          `0 20px 48px -16px rgba(15,23,42,0.62), 0 6px 20px ${rgba(tone.ring, 0.22)},`
          + 'inset 0 1px 0 rgba(255,255,255,0.08)',
      }}
    >
      {/* Decorative layers, the same three the hero header uses: a corner
          bloom in the month's own colour, a cool counterweight, and the fine
          grid that keeps a large dark panel from reading as a flat slab.
          All non-interactive and all behind the content. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-40"
          style={{ background: `radial-gradient(circle, ${tone.ring} 0%, transparent 70%)`, filter: 'blur(46px)' }} />
        <div className="absolute -bottom-24 -left-10 h-52 w-52 rounded-full opacity-20"
          style={{ background: `radial-gradient(circle, ${palette.indigo[300]} 0%, transparent 70%)`, filter: 'blur(52px)' }} />
        <svg className="absolute inset-0 h-full w-full opacity-[0.05]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="mt-grid" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M 30 0 L 0 0 0 30" fill="none" stroke="white" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#mt-grid)" />
        </svg>
      </div>

      <div className="relative flex items-center gap-4 sm:gap-6">
        <TargetRing pct={pct} colour={tone.ring} />

        <div className="min-w-0 flex-1">
          {/* Four lines, down from six.
              The "Locked" chip and the status chip both went: the ring's
              colour already says how the month is going, and whether the
              target can still be edited is a fact about a form on another
              screen, not about the month. What is left is the month, what
              came in, what it was measured against, and the one figure that
              follows — over, or still to go. */}
          <p className="text-[10.5px] font-[800] uppercase tracking-[0.18em]"
            style={{ color: 'rgba(255,255,255,0.62)' }}>
            {month}
          </p>

          {/* The headline is what came IN, not the percentage — a trainer
              scanning this wants the money, and the ring already carries the
              ratio. Counted up, like every other money figure here. */}
          <p className="mt-1.5 tabular-nums text-[34px] font-[900] leading-none text-white sm:text-[40px]"
            style={{ letterSpacing: '-0.04em', textShadow: '0 2px 24px rgba(0,0,0,0.45)' }}>
            <CountUp value={Number(data.achieved)} format={fmtCompact} reduce={!!reduce} />
          </p>
          <p className="mt-2 text-[11.5px]" style={{ color: 'rgba(255,255,255,0.52)' }}>
            of <span className="font-[800] text-white">{fmtCompact(data.target_amount)}</span>
            {' · '}{daysLeft} day{daysLeft === 1 ? '' : 's'} left
          </p>

          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-[6px] text-[12px] font-[850] tabular-nums"
            style={{
              background: 'rgba(255,255,255,0.94)',
              color: tone.ink,
              boxShadow: `0 6px 18px ${rgba(tone.ring, 0.5)}, inset 0 0 0 1px ${rgba(tone.ring, 0.28)}`,
            }}>
            {beat ? <PartyPopper size={12} /> : <TrendingUp size={12} />}
            {beat ? `${fmtCompact(surplus)} over` : `${fmtCompact(balance)} to go`}
          </span>
        </div>

        <ChevronRight size={17} className="hidden shrink-0 sm:block" style={{ color: 'rgba(255,255,255,0.4)' }} />
      </div>
    </Glass>
    </Link>
  );
}

/**
 * One of the two money figures. A button, because both of them go somewhere:
 * collected opens the payments that made it up, pending opens the people it is
 * owed by.
 *
 * ── Why this is a bar and not a ring ──────────────────────────────────────
 *
 * These two are parts of one whole — collected and pending are today's money,
 * split. Two separate donuts is the worst available form for that: a reader
 * has to compare two arc lengths, on two different circles, in two different
 * hues, to work out a ratio that a single line answers at a glance. Arc
 * length is the hardest magnitude judgement there is; length along a common
 * baseline is the easiest.
 *
 * So each figure gets a bar on the same scale, one under the other, and the
 * card carries the split itself as a single stacked line beneath them. Same
 * numbers, same links, three lengths a reader can actually compare.
 */
function RevenueBar({
  icon, label, value, sub, color, accent, pct, onClick, reduce, delay,
}: {
  icon: React.ReactNode; label: string; value: number; sub: string;
  color: string; accent: string; pct: number; onClick: () => void; reduce: boolean; delay: number;
}) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <m.button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: EASE }}
      className="group flex flex-1 flex-col gap-2 rounded-[16px] p-3.5 text-left transition-transform active:scale-[0.985]"
      style={{
        background: `linear-gradient(150deg, ${color}16 0%, ${color}07 62%, transparent 100%)`,
        border: `1px solid ${color}26`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.55)',
      }}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-white"
          style={{ background: `linear-gradient(135deg, ${color}, ${accent})`, boxShadow: `0 4px 12px ${color}40` }}>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <span className="text-[10.5px] font-[800] uppercase tracking-[0.09em]" style={{ color: C.muted }}>
            {label}
          </span>
          {/* The number is the point of the card, so it gets the size — in ink,
              so it is readable rather than tinted to match its own bar. */}
          <p className="mt-0.5 truncate text-[19px] font-[880] leading-none tracking-[-0.03em] tabular-nums sm:text-[21px]"
            style={{ color: C.ink }}>
            <CountUp value={value} format={fmtINR} reduce={reduce} />
          </p>
        </div>
        <span className="shrink-0 text-[11px] font-[800] tabular-nums" style={{ color: C.muted }}>
          {Math.round(width)}%
        </span>
      </div>

      {/* This figure's share of the money in play today, on a track the other
          bar shares — so the two lengths are directly comparable. */}
      <div className="h-[7px] w-full overflow-hidden rounded-full" style={{ background: `${color}1f` }}>
        <m.div
          className="h-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}, ${accent})` }}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${width}%` }}
          transition={{ duration: reduce ? 0 : 0.85, ease: EASE, delay }}
        />
      </div>

      <p className="truncate text-[10.5px] font-[600]" style={{ color: C.muted }}>{sub}</p>
    </m.button>
  );
}

function TodayRevenue({ d, loading }: { d: DashData; loading: boolean }) {
  const router = useRouter();
  const reduce = useReducedMotion() ?? false;

  const collected = Number(d.today_collected ?? 0);
  const pending = Number(d.total_outstanding ?? 0);
  const owing = Number(d.clients_with_balance ?? 0);
  const overdue = Number(d.overdue_clients ?? 0);
  const payments = Number(d.today_payments ?? 0);

  const total = collected + pending;
  const pct = total > 0 ? (collected / total) * 100 : 0;

  // Zero revenue does not need six rows of bars to say zero. Keep the read
  // and the link, drop the empty panel.
  if (!loading && collected === 0 && pending === 0) {
    return (
      <Link href="/finance/collected-payments"
        className="block rounded-[18px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ outlineColor: palette.emerald[600] }}>
        <Glass className="flex items-center gap-3 px-4 py-3" wash={C.success}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
            style={{ background: rgba(palette.emerald[500], 0.10), color: palette.emerald[700] }}>
            <IndianRupee size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[13px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>Today&apos;s Revenue</h3>
            <p className="mt-0.5 text-[11.5px] font-[600]" style={{ color: C.muted }}>
              No payments today · nothing pending.
            </p>
          </div>
          <ChevronRight size={16} aria-hidden style={{ color: C.muted }} />
        </Glass>
      </Link>
    );
  }

  return (
    // The whole card opens today's payments; the two halves override that with
    // their own destinations. A div rather than a button so the halves are not
    // buttons inside a button.
    <Glass
      className="cursor-pointer p-4 sm:p-5"
      wash={C.success}
      onClick={() => router.push('/finance/collected-payments')}
    >
      {/* The header carries the card's colour, so the money below it does not
          have to. A single emerald→amber wash on the rule under the title is
          the same split the bars describe, read as one gesture. */}
      <div className="mb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-white"
              style={{
                background: `linear-gradient(135deg, ${palette.emerald[600]}, ${palette.emerald[400]})`,
                boxShadow: `0 5px 14px ${C.success}45`,
              }}>
              <IndianRupee size={15} />
            </span>
            <div>
              <h3 className="text-[14px] font-[780] tracking-[-0.01em] sm:text-[15px]" style={{ color: C.ink }}>
                Today&apos;s Revenue
              </h3>
              <p className="mt-0.5 text-[10.5px] font-[500]" style={{ color: C.muted }}>
                {loading ? 'Refreshing…' : `${payments} payment${payments === 1 ? '' : 's'} today`}
              </p>
            </div>
          </div>
          {overdue > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-[750] uppercase tracking-[0.08em]"
              style={{ background: `${C.danger}14`, color: C.danger }}>
              {overdue} overdue
            </span>
          )}
        </div>
        <div className="mt-3 h-[2px] w-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${palette.emerald[500]}, ${palette.amber[400]}, transparent)` }} />
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <RevenueBar
          icon={<Wallet size={15} />} label="Collected Today" value={collected}
          pct={pct}
          sub={payments > 0 ? `across ${payments} payment${payments === 1 ? '' : 's'}` : 'nothing yet today'}
          color={C.success} accent={palette.emerald[400]} reduce={reduce} delay={0}
          onClick={() => router.push('/finance/collected-payments')}
        />
        <RevenueBar
          icon={<Clock size={15} />} label="Pending" value={pending}
          pct={total > 0 ? 100 - pct : 0}
          sub={owing > 0 ? `from ${owing} member${owing === 1 ? '' : 's'}` : 'all balances clear'}
          color={C.warning} accent={palette.amber[400]} reduce={reduce} delay={0.07}
          onClick={() => router.push('/finance/dues')}
        />
      </div>

      {/* The split itself, as one line.
          Two segments of one whole rather than two bars side by side, with a
          2px gap so the fills never touch and the boundary is a real edge
          rather than a colour change. Hidden when there is nothing at all in
          play, because an empty bar reads as 0% collected rather than as "no
          money today". */}
      {total > 0 && (
        <div className="mt-3.5">
          <div className="flex h-[9px] w-full gap-[2px] overflow-hidden rounded-full">
            <m.div
              className="h-full rounded-full"
              style={{ background: `linear-gradient(90deg, ${palette.emerald[600]}, ${palette.emerald[400]})` }}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: reduce ? 0 : 0.8, ease: EASE }}
            />
            <m.div
              className="h-full flex-1 rounded-full"
              style={{ background: `linear-gradient(90deg, ${palette.amber[300]}, ${palette.amber[500]})` }}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : 0.5, ease: EASE, delay: 0.25 }}
            />
          </div>
          {/* Direct labels rather than a legend box: two series, both named
              right here, so identity never rests on the colour alone. */}
          <div className="mt-2 flex items-center justify-between text-[10.5px] font-[650]" style={{ color: C.muted }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: palette.emerald[500] }} aria-hidden />
              {Math.round(pct)}% collected
            </span>
            <span className="tabular-nums">{fmtINR(total)} in play</span>
            <span className="inline-flex items-center gap-1.5">
              {Math.round(100 - pct)}% pending
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: palette.amber[500] }} aria-hidden />
            </span>
          </div>
        </div>
      )}

    </Glass>
  );
}

// ─── Section 6 — AI Coach ──────────────────────────────────────────────────────
//
// This was the "AI Copilot", and it read as a wall of alerts: six aggregate
// numbers off the dashboard summary, each rendered as a tinted box with a
// sentence in it. It could say "3 packages expired" but not whose, so every
// card was a dead end that dropped you on a list page to start the search
// again. Colour was the only thing carrying urgency.
//
// It now reads the rows rather than the totals — renewals_due, top_dues and
// birthdays each carry a name and a mobile number — so an insight knows who it
// is about and can offer to message them. The prioritisation lives in
// lib/coach-insights.ts, away from the rendering, because the ordering is the
// part with judgement in it.
//
// ── One action at a time ──────────────────────────────────────────────────
//
// You cannot WhatsApp five people in one click, and a button that pretends
// otherwise is worse than one that doesn't. The Suggested Action bar works on
// the selected insight and walks its cohort one contact at a time, naming who
// is next and counting down what is left. That is honest about what a tap
// does, and it is still one tap per client.
export function AICoach({ d, ops, birthdays, studioName, excludeTop = false, reviews = [], opsFailed = false }: {
  d: DashData;
  ops: OpsData | null;
  birthdays: CoachBirthday[];
  studioName: string;
  /** Submitted member workouts the trainer still has to review. */
  reviews?: CoachReview[];
  /** The cockpit's Do this next card promotes insights[0]; the board then
   *  lists the remainder so the same action never renders twice. */
  excludeTop?: boolean;
  /** Renewals/dues/unbooked could not be read, so "all clear" would be a
   *  claim about data this board never saw. */
  opsFailed?: boolean;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();

  const insights = useMemo(() => buildCoachInsights({
    dash: d,
    renewals: ops?.renewals_due?.map((r) => ({
      id: r.id, name: r.name, mobile: r.mobile,
      days_left: r.days_left, balance_amount: r.balance_amount,
    })),
    dues: ops?.top_dues?.map((t) => ({
      id: t.id, name: t.name, mobile: t.mobile,
      balance_amount: t.balance_amount, due_status: t.due_status,
    })),
    unscheduled: ops?.today_unscheduled?.map((u) => ({
      client_id: u.client_id, client_name: u.client_name,
      client_mobile: u.client_mobile, plan_name: u.plan_name,
      start_time: u.start_time,
    })),
    birthdays,
    reviews,
    studioName,
  }), [d, ops, birthdays, reviews, studioName]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Which contact the next tap will reach. Reset whenever the cohort changes,
  // so switching insight never resumes halfway through a different list.
  const [cursor, setCursor] = useState(0);
  // Opening WhatsApp or the dialer is not proof anything was sent. The board
  // asks before advancing, for the same reason the card above it does: a
  // backed-out message must not skip the next client.
  const [confirming, setConfirming] = useState(false);

  const shown = excludeTop ? insights.slice(1) : insights;
  const selected = shown.find((i) => i.id === selectedId) ?? shown[0] ?? null;
  const targets = useMemo(() => (selected ? reachable(selected.contacts) : []), [selected]);
  const next = targets[Math.min(cursor, Math.max(targets.length - 1, 0))] ?? null;
  const remaining = Math.max(targets.length - cursor, 0);

  const pick = (id: string) => { setSelectedId(id); setCursor(0); setConfirming(false); };

  const act = (kind: 'whatsapp' | 'call') => {
    if (!selected || !next) return;
    const href = kind === 'whatsapp'
      ? whatsappLink(next, selected.message(next.name))
      : telLink(next);
    if (!href) return;
    // WhatsApp is a different origin; the dialer is a scheme handler. Both want
    // a new context so the dashboard is still here when the trainer comes back.
    window.open(href, kind === 'whatsapp' ? '_blank' : '_self', 'noopener,noreferrer');
    setConfirming(true);
  };

  const confirmContact = () => {
    setCursor((c) => Math.min(c + 1, targets.length));
    setConfirming(false);
  };

  const TONE: Record<Urgency, { fg: string; bg: string; border: string; label: string; Icon: typeof AlertTriangle }> = {
    critical: { fg: palette.red[600],     bg: rgba(palette.red[600], 0.08),     border: rgba(palette.red[600], 0.20),     label: 'Urgent',    Icon: AlertTriangle },
    warning:  { fg: palette.amber[700],   bg: rgba(palette.amber[600], 0.10),   border: rgba(palette.amber[600], 0.22),   label: 'Soon',      Icon: Clock },
    info:     { fg: palette.blue[500],    bg: rgba(palette.blue[500], 0.08),    border: rgba(palette.blue[500], 0.20),    label: 'Nice to do', Icon: Sparkles },
  };

  const done = shown.length === 0;
  // An empty board usually means all clear. With excludeTop it can instead
  // mean the promoted card above IS the whole list — claiming "nothing in
  // the next seven days" there would contradict the card the trainer just read.
  const promotedOnly = excludeTop && shown.length === 0 && insights.length > 0;

  // An empty board is a status, not a destination. It used to keep a full
  // card — icon tile, title, dated subhead, a 36px empty panel — for a
  // sentence that fits on one line, and pushed the money chapter down with it.
  if (promotedOnly || done) {
    return (
      <Glass className="flex items-center gap-3 px-4 py-3" wash={palette.emerald[500]}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
          style={{ background: rgba(palette.emerald[500], 0.10), color: palette.emerald[700] }}>
          <ShieldCheck size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>AI Coach</h3>
          <p className="mt-0.5 truncate text-[11.5px] font-[600]" style={{ color: C.muted }}>
            {promotedOnly
              ? (opsFailed ? 'Some checks did not load.' : 'Nothing else to review.')
              : (opsFailed ? 'Some checks did not load.' : 'Nothing needs you right now.')}
          </p>
        </div>
      </Glass>
    );
  }

  return (
    <Glass className="overflow-hidden p-4 sm:p-5"
      style={{ background: `linear-gradient(155deg, ${rgba(palette.blue[500], 0.17)}, ${rgba(palette.blue[500], 0.04)})` }}>
      {/* Header */}
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] text-white"
          style={{
            background: `linear-gradient(135deg, ${palette.blue[450]}, ${palette.blue[600]})`,
            boxShadow: `0 6px 18px ${rgba(palette.blue[500], 0.38)}`,
          }}>
          <Sparkles size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] sm:text-[16px] font-[800] tracking-[-0.015em]" style={{ color: C.ink }}>
            AI Coach
          </h3>
          <p className="text-[11px] font-[600]" style={{ color: C.muted }}>
            <span aria-hidden>💡</span> Today
          </p>
        </div>
        {!done && (
          <span className="shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-[800] tabular-nums"
            style={{ background: rgba(palette.blue[500], 0.10), color: palette.blue[600] }}>
            {shown.length} to review
          </span>
        )}
      </div>

      {promotedOnly ? (
        <div className="flex items-center gap-2.5 rounded-[13px] px-3 py-2.5"
          style={{ background: rgba(palette.emerald[500], 0.09) }}>
          <ShieldCheck size={16} style={{ color: palette.emerald[600] }} />
          <p className="text-[12px] font-[700]" style={{ color: C.ink }}>
            Nothing else to review.
          </p>
        </div>
      ) : done ? (
        <div className="flex flex-col items-center py-9 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-[15px]"
            style={{ background: rgba(palette.emerald[500], 0.12), color: palette.emerald[600] }}>
            <ShieldCheck size={22} />
          </span>
          <p className="mt-2.5 text-[13px] font-[750]" style={{ color: C.ink }}>
            {opsFailed ? 'Some checks did not load' : 'Nothing needs you right now'}
          </p>
          <p className="mt-0.5 text-[11.5px]" style={{ color: C.muted }}>
            {opsFailed
              ? 'Renewals and dues could not be checked. Try again before treating the day as clear.'
              : 'No expiries, dues or birthdays in the next seven days.'}
          </p>
        </div>
      ) : (
        <>
          {/* Insights — radiogroup, because picking one drives the action bar */}
          <div className="space-y-2" role="radiogroup" aria-label="Coaching insights">
            {shown.map((ins, i) => {
              const t = TONE[ins.urgency];
              const isSel = selected?.id === ins.id;
              return (
                <m.button
                  key={ins.id}
                  type="button"
                  role="radio"
                  aria-checked={isSel}
                  onClick={() => pick(ins.id)}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduce ? 0 : i * 0.04, duration: 0.24, ease: EASE }}
                  className="w-full rounded-[15px] p-3 text-left transition-[background,border-color,box-shadow] duration-200 active:scale-[0.99]"
                  style={{
                    background: isSel ? t.bg : 'rgba(255,255,255,0.55)',
                    border: `1px solid ${isSel ? t.border : 'rgba(15,23,42,0.07)'}`,
                    boxShadow: isSel ? `0 6px 18px ${rgba(palette.gray[900], 0.06)}` : 'none',
                  }}>
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-white"
                      style={{ background: t.fg }}>
                      <t.Icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[12.5px] font-[760] leading-tight" style={{ color: C.ink }}>
                          {ins.title}
                        </p>
                        {/* Urgency in words as well as colour — colour alone is
                            not a signal for everyone. */}
                        <span className="shrink-0 rounded-full px-1.5 py-[1px] text-[10px] font-[800] uppercase tracking-wide"
                          style={{ background: t.bg, color: t.fg }}>
                          {t.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] font-[500] leading-snug" style={{ color: C.muted }}>
                        {ins.detail}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-[800] tabular-nums"
                      style={{ background: t.bg, color: t.fg }} aria-label={`${ins.count} affected`}>
                      {ins.count}
                    </span>
                  </div>
                </m.button>
              );
            })}
          </div>

          {opsFailed && (
            <p className="mt-2.5 rounded-[10px] px-2.5 py-1.5 text-[10.5px] font-[650] leading-snug"
              style={{ background: rgba(palette.amber[500], 0.12), color: palette.amber[700] }}>
              Renewals and dues could not be checked, so this list may be incomplete.
            </p>
          )}

          {/* Suggested action */}
          {selected && (
            <m.div
              key={selected.id}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, ease: EASE }}
              className="mt-4 rounded-[16px] p-3"
              style={{
                background: 'rgba(255,255,255,0.62)',
                border: '1px solid rgba(15,23,42,0.07)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              }}>
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <p className="text-[11px] font-[800] uppercase tracking-[0.1em]" style={{ color: C.muted }}>
                  Suggested action
                </p>
                {targets.length > 0 && (
                  <span className="text-[10.5px] font-[650] tabular-nums" style={{ color: C.muted }} aria-live="polite">
                    {remaining > 0 ? `${remaining} of ${targets.length} left` : 'All contacted'}
                  </span>
                )}
              </div>

              {targets.length === 0 ? (
                <>
                  {/* ── Two different silences, and they are not the same ──
                      An insight with NO contacts has not looked at anybody:
                      `inactive` is arithmetic on a COUNT(*), so there is no
                      list here to hold a number. Saying "no mobile number on
                      file" for that case states, as fact, something nothing
                      has checked — and sends a trainer hunting for numbers
                      that are already on the record.

                      An insight WITH contacts, none of them reachable, has
                      genuinely looked and found nothing. Only that one has
                      earned the original sentence. */}
                  <p className="mb-2.5 text-[11.5px] leading-snug" style={{ color: C.muted }}>
                    {selected.openHint ?? (selected.contacts.length === 0
                      ? 'Not loaded here — open the list to see who they are.'
                      : 'No mobile number on file for these clients.')}
                  </p>
                  <button type="button" onClick={() => router.push(selected.href)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-[12.5px] font-[750] transition active:scale-[0.98]"
                    style={{ background: rgba(palette.blue[500], 0.10), color: palette.blue[600] }}>
                    {selected.openLabel ?? 'Open the list'} <ChevronRight size={14} />
                  </button>
                </>
              ) : (
                <>
                  <p className="mb-2.5 truncate text-[11.5px] font-[600]" style={{ color: C.ink }}>
                    {remaining > 0 ? <>Next: <span style={{ color: palette.blue[600] }}>{next?.name}</span></> : 'Everyone on this list has been contacted.'}
                  </p>
                  {/* h-11 = 44px: the minimum a thumb can hit reliably. */}
                  {confirming ? (
                    <div role="group" aria-label="Confirm contact" className="rounded-[12px] p-2"
                      style={{ background: 'rgba(15,23,42,0.04)', border: '1px solid rgba(15,23,42,0.10)' }}>
                      <p className="text-[11.5px] font-[650]" style={{ color: C.ink }}>
                        Did you contact {next?.name}?
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={confirmContact}
                          className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[780] text-white transition active:scale-[0.98]"
                          style={{ background: 'var(--action)' }}>
                          Yes, next
                        </button>
                        <button type="button" onClick={() => setConfirming(false)}
                          className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[750] transition active:scale-[0.98]"
                          style={{ background: 'rgba(15,23,42,0.05)', border: '1px solid rgba(15,23,42,0.10)', color: C.muted }}>
                          Not yet
                        </button>
                      </div>
                    </div>
                  ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => act('whatsapp')} disabled={remaining === 0}
                      aria-label={next ? `Send WhatsApp to ${next.name}` : 'Send WhatsApp'}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] text-[12.5px] font-[780] text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                      style={{
                        background: palette.emerald[700],
                        boxShadow: remaining === 0 ? 'none' : `0 6px 16px ${rgba(palette.emerald[500], 0.34)}`,
                      }}>
                      <MessageCircle size={15} /> Send WhatsApp
                    </button>
                    <button type="button" onClick={() => act('call')} disabled={remaining === 0}
                      aria-label={next ? `Call ${next.name}` : 'Call clients'}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] text-[12.5px] font-[780] text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                      style={{
                        background: `linear-gradient(135deg, ${palette.blue[450]}, ${palette.blue[600]})`,
                        boxShadow: remaining === 0 ? 'none' : `0 6px 16px ${rgba(palette.blue[500], 0.34)}`,
                      }}>
                      <Phone size={15} /> Call Clients
                    </button>
                  </div>
                  )}
                </>
              )}
            </m.div>
          )}
        </>
      )}
    </Glass>
  );
}

// ─── Today's Schedule — the first thing under the hero ────────────────────────
//
// The question a studio owner opens the app to answer: who am I training today,
// and what are they doing. It sits directly under the hero because it is the
// only section whose answer changes what happens in the next hour — revenue and
// retention can wait until after the 7am.
//
// ── Why this is deliberately quiet ─────────────────────────────────────────
//
// It used to be the loudest thing on the page. A tinted header band, a 40px
// saturated red icon with a coloured glow, the session count set at 27px, a
// progress ring, and then "next up" rendered as a full navy gradient slab with
// its own light source — directly beneath a navy gradient hero. Two heavy dark
// cards stacked, and the eye went to the second one. The hero stopped being the
// hero.
//
// So the hierarchy is carried by position and one small label instead of by a
// second slab: flat header, no ring, no oversized count, and the next session
// marked with a chip rather than a card of its own. Nothing here out-weighs the
// thing above it.
//
// ── Two lists, one queue ───────────────────────────────────────────────────
//
// A BOOKED slot is a row in pt_sessions with a time. A DUE client is one whose
// programme prescribes today's weekday, whether or not anyone wrote it in the
// diary. They used to be rendered as two separate sections, which asked the
// reader to merge them mentally to answer "who is next".
//
// They are one queue now, in the order the day happens: booked slots by their
// start time, then the untimed ones. Nobody has said when the untimed sessions
// are, so they cannot be interleaved honestly — they go after, in roster order.
//
// Both lists are kept, because a studio that works off programmes rather than
// an appointment book has an empty pt_sessions table, and a panel that can only
// ever say "nothing scheduled" trains the reader to skip it.
//
// ── What is not shown ──────────────────────────────────────────────────────
//
// Completed sessions. This card answers "what is left", and a finished session
// is not left. Cancelled ones go too — same reasoning, and with only two rows
// visible, one of them spent on a session that is not happening is a row
// wasted. The count of finished sessions is still on the card, in small text,
// so the day's progress is not lost with them.
//
// ── Two rows ───────────────────────────────────────────────────────────────
//
// The whole day used to be listed. On a phone that pushed everything below it
// off the screen for a panel whose job is "what next". Two rows is what you can
// act on before looking again; the rest is one tap away and the tap is labelled
// with how many.
//
// ── Why the programme name and not the session title ──────────────────────
//
// pt_sessions.title is usually "PT Session", which tells a trainer nothing.
// What they want at 6:55 is the programme they are about to coach.

/** How many rows the card shows before deferring to the full list. */
export const TODAY_VISIBLE = 2;

/** A booked slot and a due client, reduced to the fields a row needs. */
export type TodayRow = {
  key: string;
  name: string | null;
  photo: string | null;
  sub: string;
  /** Wall-clock start, or null for a due client nobody has scheduled. */
  time: string | null;
  href: string;
  /**
   * This session has been started and not finished.
   *
   * The card cannot work this out for itself: the queue is already ordered
   * with the running session first, so a card that assumed "row one is
   * running" would label the first row LIVE on a morning where nobody has
   * started yet. Which is most mornings.
   */
  live: boolean;
  /**
   * Why this client is on today's list. A booked slot is an appointment; a
   * programme/enrolment row is only the day they usually train. The card used
   * to call both "Next" and offer "Start", which read as a booking the studio
   * did not have.
   */
  source: TodayClient['source'];
  /**
   * Something about the programme the trainer should know before starting:
   * it ran past its last week, or it has nothing in it. Null when all's well.
   */
  note: string | null;
};

/**
 * Everything still to do today, in the order the day happens.
 *
 * Exported and pure because the rules in it are the ones that are easy to get
 * quietly wrong and impossible to see in a screenshot: a completed session
 * that stays in the list, an out-of-order queue, a cap that counts the wrong
 * rows. Testing them through the rendered dashboard would mean mocking half
 * the app to assert on data.
 *
 * ── Now, then next ────────────────────────────────────────────────────────
 *
 * Two rows are visible, and they answer two different questions: who is on
 * the floor right now, and who walks in after them. So a session that has
 * been STARTED comes first, whatever the clock says — a 07:00 client still
 * training at 07:40 is the one the trainer is standing in front of, and the
 * 07:30 client who has not arrived is not.
 *
 * That is the only reordering this does, and it is a STABLE partition: within
 * the running rows and within the rest, the server's order is untouched. The
 * roster arrives ordered — earliest first, untimed after, rest days last —
 * and a second opinion about the clock here would put this card and the full
 * list at /pt-os/today into disagreement about who is next.
 *
 * Finishing a workout sets the session to completed, which drops it out
 * entirely; whoever was second becomes first, and the queue closes up behind
 * them without anything else having to happen.
 */
export function buildTodayQueue(roster: TodayClient[]): TodayRow[] {
  const running = (c: TodayClient) => c.session_status === 'in_progress';
  const remaining = roster
    // A finished session is not "left to do". With two rows visible, one spent
    // on somebody already trained is a row wasted.
    .filter((c) => c.session_status !== 'completed')
    // A rest day is a real answer on the full list, where there is room to say
    // "nothing scheduled". It is not one of the two things left to do.
    .filter((c) => !c.is_rest_day);

  return [...remaining.filter(running), ...remaining.filter((c) => !running(c))]
    .map((c) => ({
      key: c.client_id,
      name: c.client_name,
      photo: c.client_photo,
      live: running(c),
      sub: !c.plan_name
        ? 'No programme yet'
        : c.planned_exercises > 0
          ? `${c.plan_name} · ${c.planned_exercises} exercise${c.planned_exercises === 1 ? '' : 's'}`
          : c.plan_name,
      time: c.start_time,
      // Every row goes to the same place: the full list, in this same order,
      // where each client has their own Start button.
      href: '/pt-os/today',
      source: c.source,
      note: programmeNote(c),
    }));
}

/** The one row the hero dock offers next, with the verb the day has earned. */
export function heroNext(clients: TodayClient[]): { row: TodayRow; cta: 'Resume' | 'Start session' } | null {
  const row = buildTodayQueue(clients)[0];
  return row ? { row, cta: row.live ? 'Resume' : 'Start session' } : null;
}

// programmeNote lives in lib/today-notes so /pt-os/today can use it without
// importing the dashboard; re-exported here for callers that already do.
export { programmeNote } from '@/lib/today-notes';

function TodaySchedule({ pendingReviews, reviewsSettled, reviewsFailed, roster }: {
  pendingReviews: WorkoutPendingReview[];
  /** False until the review read has answered — the card must not call the
   *  day done while it is still checking. */
  reviewsSettled: boolean;
  /** True when the review read failed and there is no earlier answer to use. */
  reviewsFailed: boolean;
  /** The dashboard parent's one roster read; this card no longer fetches. */
  roster: AsyncState<TodayRoster>;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();

  const clients = useMemo(() => roster.data?.clients ?? [], [roster.data?.clients]);
  const done = clients.filter((c) => c.session_status === 'completed').length;
  const queue = useMemo(() => buildTodayQueue(clients), [clients]);
  const loading = roster.loading;
  const failed = !!roster.error && !roster.data;

  const shown = queue.slice(0, TODAY_VISIBLE);
  const hidden = queue.length - shown.length;
  // The day's ring: sessions finished out of sessions the day holds. A rest
  // day is not a session, so it is out of both.
  const dayTotal = done + queue.length;
  const reviewCount = pendingReviews.length;
  const latestReview = pendingReviews[0] ?? null;

  return (
    <Glass className="overflow-hidden" wash={C.primary}>
      {/* ── Header ─────────────────────────────────────────────────────────
          A warm mark, the title, and the day's progress as an activity ring —
          nothing else. The date line and the "2 to go · 1 done" chips were
          dropped to keep the card compact; the ring already says both.
          The old header wore the overdue red and put "3 left" in a red pill,
          which read as an error on a morning that was simply ahead. */}
      <div className="relative px-4 pb-3 pt-4 sm:px-5">
        <span aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full opacity-[0.16] blur-3xl"
          style={{ background: gradient(todayMark.from, todayMark.to) }} />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white"
            style={{
              background: gradient(todayMark.from, todayMark.to),
              boxShadow: `0 8px 20px -6px ${todayMark.glow}, inset 0 1px 0 rgba(255,255,255,0.35)`,
            }}>
            <CalendarClock size={19} strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[16px] font-[800] tracking-[-0.02em]" style={{ color: C.ink }}>
              Today&apos;s Sessions
            </h3>
          </div>
          {roster.hasResolved && dayTotal > 0 && (
            <DayRing done={done} total={dayTotal} reduce={!!reduce} />
          )}
        </div>
      </div>

      <div className="px-3 pb-3.5 sm:px-4">
        {loading && !roster.hasResolved && (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-[18px] p-3" style={{ background: 'rgba(15,23,42,0.03)' }}>
                <Skel w="w-11" h="h-11" r="rounded-full" />
                <div className="flex-1 space-y-1.5"><Skel w="w-28" h="h-3" /><Skel w="w-36" h="h-2.5" /></div>
              </div>
            ))}
          </div>
        )}

        {!loading && queue.length === 0 && !reviewsSettled && (
          <div className="flex items-center gap-3 rounded-[18px] p-3" style={{ background: 'rgba(15,23,42,0.03)' }}>
            <Skel w="w-9" h="h-9" r="rounded-full" />
            <div className="flex-1 space-y-1.5"><Skel w="w-36" h="h-3" /><Skel w="w-24" h="h-2.5" /></div>
          </div>
        )}

        {!loading && queue.length === 0 && reviewsSettled && reviewCount === 0 && (
          failed ? (
            /* The hero dock reads the same failed fetch. Saying "Nothing on
               today" here would contradict it and state, as fact, something
               this read did not check. */
            <div className="flex flex-col items-center rounded-[20px] px-4 py-4 text-center"
              style={{ background: 'rgba(15,23,42,0.025)' }}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full"
                style={{ background: 'rgba(180,83,9,0.12)', color: palette.amber[700] }}>
                <AlertTriangle size={18} />
              </span>
              <p className="mt-2 text-[14px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>
                Today&apos;s list didn&apos;t load.
              </p>
              <p className="mt-0.5 max-w-[34ch] text-[11.5px] leading-[1.5]" style={{ color: C.muted }}>
                Check the connection, then open Today for the full list.
              </p>
              <Link href="/pt-os/today"
                className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-[750] text-white transition-transform active:scale-95"
                style={{ background: gradient(rowTones.next.from, rowTones.next.to), boxShadow: `0 8px 18px -8px ${rowTones.next.glow}` }}>
                Open today <ChevronRight size={13} />
              </Link>
            </div>
          ) : done > 0 ? (
            /* A finished day is one line, not a 150px empty state. The tall
               centred block was the same shape as "nothing on today", which
               made a completed day look like a screen waiting for input. */
            <div className="flex items-center gap-3 rounded-[18px] px-3.5 py-2.5"
              style={{ background: rowTones.live.wash }}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                style={{
                  background: gradient(rowTones.live.from, rowTones.live.to),
                  boxShadow: `0 8px 20px -8px ${rowTones.live.glow}`,
                }}>
                <CheckCircle2 size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>
                  {reviewsFailed ? 'Sessions done for today' : 'All done for today'}
                </p>
                {reviewsFailed && (
                  <p className="mt-0.5 text-[11px] leading-[1.45]" style={{ color: C.muted }}>
                    The review queue did not come back — check it before closing the day.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-[20px] px-4 py-4 text-center"
              style={{ background: 'rgba(15,23,42,0.025)' }}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full text-white"
                style={{
                  background: gradient(todayMark.from, todayMark.to),
                  boxShadow: `0 8px 20px -8px ${todayMark.glow}`,
                }}>
                <CalendarClock size={18} />
              </span>
              <p className="mt-2 text-[14px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>
                Nothing on today
              </p>
              <p className="mt-0.5 max-w-[34ch] text-[11.5px] leading-[1.5]" style={{ color: C.muted }}>
                {/* Names all three sources: a studio whose training days live on
                    the enrolment form must not be told nobody trains today. */}
                No bookings, programme day or enrolment today.
              </p>
              {reviewsFailed && (
                <p className="mt-1 max-w-[34ch] text-[11px] leading-[1.5]" style={{ color: C.muted }}>
                  The review queue did not come back — check it before closing the day.
                </p>
              )}
              <button onClick={() => router.push('/pt-os/schedule-session')}
                className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-[750] text-white transition-transform active:scale-95"
                style={{ background: gradient(rowTones.next.from, rowTones.next.to), boxShadow: `0 8px 18px -8px ${rowTones.next.glow}` }}>
                <CalendarPlus size={13} /> Schedule a session
              </button>
            </div>
          )
        )}

        {shown.length > 0 && (
          <div className="space-y-2">
            {shown.map((r, i) => {
              // Two different promises, and the row has to say which it is.
              //
              // ON THE FLOOR is the session that has been started and not
              // finished — the person the trainer is standing in front of.
              // NEXT is the first one that has not, whether that is row one on
              // a morning nobody has begun, or row two behind a live session.
              //
              // The queue is already ordered so this is a matter of reading
              // `live` rather than counting rows: labelling by index alone
              // would put NEXT on a client who is mid-set.
              const booked = r.source === 'booked';
              // Only a real appointment is "next". A programme or enrolment
              // day is the day they usually train, not a slot the studio is
              // holding, and the card must not promote it with the same word.
              const nextUp = !r.live && booked
                && !shown.slice(0, i).some((p) => !p.live && p.source === 'booked');
              const toneKey: RowTone = r.live ? 'live' : nextUp ? 'next' : 'waiting';
              const tone = rowTones[toneKey];
              const t12 = r.time ? fmtTime12(r.time) : null;
              const stateLabel = r.live ? 'On the floor' : nextUp ? 'Next'
                : !booked ? (r.source === 'programme' ? 'Programme day' : 'Training day') : null;
              const quietAction = !r.live && !booked;
              return (
                <m.button
                  key={r.key}
                  type="button"
                  onClick={() => router.push(r.href)}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduce ? 0 : i * 0.06, duration: 0.3, ease: EASE }}
                  className="group relative flex w-full flex-col overflow-hidden rounded-[20px] p-3 text-left transition-transform active:scale-[0.985]"
                  style={{
                    background: toneKey === 'waiting' ? 'rgba(15,23,42,0.025)' : tone.wash,
                    border: `1px solid ${toneKey === 'waiting' ? 'rgba(15,23,42,0.06)' : tone.wash}`,
                    boxShadow: r.live ? `0 10px 24px -14px ${tone.glow}` : 'none',
                  }}
                >
                  <span className="flex w-full items-center gap-2.5 sm:gap-3">
                  {/* Time first, the way a day is read. A due client with no
                      time says "Any time" rather than inventing one. */}
                  <span className="flex w-[40px] shrink-0 flex-col items-center leading-none sm:w-[46px]">
                    {t12 ? (
                      <>
                        <span className="text-[15px] font-[800] tabular-nums tracking-[-0.02em]" style={{ color: C.ink }}>
                          {t12.replace(/\s?[AP]M$/i, '')}
                        </span>
                        <span className="mt-1 text-[10.5px] font-[750] uppercase tracking-[0.06em]" style={{ color: C.muted }}>
                          {/[AP]M$/i.exec(t12)?.[0] ?? ''}
                        </span>
                      </>
                    ) : (
                      <span className="text-center text-[10.5px] font-[700] leading-[1.2]" style={{ color: C.muted }}>Any<br />time</span>
                    )}
                  </span>

                  {/* The avatar in a gradient halo: the row's state as colour. */}
                  <span className="relative shrink-0 rounded-full p-[2px]" style={{ background: gradient(tone.from, tone.to) }}>
                    <ClientAvatar
                      name={r.name}
                      photoUrl={r.photo}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-[11px] font-[820] ring-2 ring-white"
                      style={{ background: 'white', color: tone.ink }} />
                    {r.live && (
                      <span aria-hidden className={cn('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white', !reduce && 'animate-pulse')}
                        style={{ background: C.success }} />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    {/* The state sits ABOVE the name, not beside it: beside it,
                        a phone row had room for "M" of "Myself". */}
                    {stateLabel && (
                      <span className="mb-0.5 inline-flex items-center rounded-full px-1.5 py-[1px] text-[10px] font-[820] uppercase tracking-[0.08em]"
                        style={r.live || nextUp
                          ? { background: tone.ink, color: palette.gray[0] }
                          : { background: 'rgba(15,23,42,0.06)', color: C.muted, boxShadow: 'inset 0 0 0 1px rgba(15,23,42,0.10)' }}>
                        {stateLabel}
                      </span>
                    )}
                    <span className="block truncate text-[14px] font-[750] tracking-[-0.01em]" style={{ color: C.ink }}>
                      {r.name ?? 'Unknown client'}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] font-[560]" style={{ color: C.muted }}>
                      {/* Kept as one string with the time for the full list's
                          parity: fmtTime12(r.time) is what both screens show. */}
                      <span className="sr-only">{r.time ? `${fmtTime12(r.time)} · ` : ''}</span>
                      {r.sub}
                    </span>
                  </span>

                  {/* Resume, not Start, once a log is open — pressing Start on
                      a session already running is how a trainer ends up with
                      two logs for one workout. Always a solid, readable
                      button: the waiting rows' old grey-on-white pill was
                      invisible. */}
                  <span className="inline-flex h-[34px] shrink-0 items-center gap-0.5 rounded-full px-3 text-[12px] font-[800] transition-transform group-hover:translate-x-0.5 sm:px-3.5"
                    style={{
                      background: quietAction ? 'rgba(15,23,42,0.06)' : toneKey === 'waiting' ? C.ink : tone.ink,
                      color: quietAction ? C.ink : palette.gray[0],
                      boxShadow: quietAction || toneKey === 'waiting' ? 'none' : `0 6px 14px -6px ${tone.glow}`,
                    }}>
                    {r.live ? 'Resume' : booked ? 'Start' : 'Open'} <ChevronRight size={13} />
                  </span>
                  </span>

                  {/* A programme warning gets the row's full width — squeezed
                      into the text column it read "Finished 1 we…". */}
                  {r.note && (
                    <span className="mt-2 flex w-full items-center gap-1.5 rounded-[12px] px-2.5 py-1.5 text-[11px] font-[700]"
                      style={{ background: rgba(palette.amber[500], 0.14), color: palette.amber[700] }}>
                      <AlertTriangle size={12} className="shrink-0" />
                      <span className="min-w-0">{r.note}</span>
                    </span>
                  )}
                </m.button>
              );
            })}

            {hidden > 0 && (
              <button
                type="button"
                onClick={() => router.push('/pt-os/today')}
                className="mx-auto mt-1 flex items-center justify-center gap-1 rounded-full px-4 py-2 text-[12px] font-[750] transition-colors hover:bg-[rgba(15,23,42,0.05)]"
                style={{ color: rowTones.next.ink, background: rowTones.next.wash }}
              >
                +{hidden} more today <ChevronRight size={13} />
              </button>
            )}
          </div>
        )}

        {reviewsFailed && shown.length > 0 && (
          <p className="mt-2 px-1 text-[11px] leading-[1.5]" style={{ color: C.muted }}>
            The review queue did not come back — check it before closing the day.
          </p>
        )}

        {/* A submitted member workout is `completed` for the roster, so the
            card above is right that the session happened — and wrong to imply
            nothing is left. The review is the remaining work, and it is shown
            here rather than only on the client's workout-log page, which the
            dashboard had no reason to send anyone to. */}
        {reviewCount > 0 && latestReview && (
          <button
            type="button"
            onClick={() => router.push(`/pt-os/clients/${latestReview.client_id}/workout-log`)}
            className="mt-2 flex w-full items-center gap-2.5 rounded-[18px] px-3 py-2.5 text-left transition-transform active:scale-[0.985]"
            style={{
              background: rgba(palette.amber[500], 0.12),
              border: `1px solid ${rgba(palette.amber[500], 0.24)}`,
            }}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
              style={{ background: gradient(palette.amber[400], palette.amber[600]) }}>
              <ClipboardCheck size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>
                {reviewCount} self-{reviewCount === 1 ? 'workout' : 'workouts'} to review
              </span>
              <span className="mt-0.5 block truncate text-[11px] font-[560]" style={{ color: C.muted }}>
                {done > 0 ? 'Today’s sessions are done. ' : ''}
                Latest: {latestReview.client_name}
              </span>
            </span>
            <span className="inline-flex h-[32px] shrink-0 items-center gap-0.5 rounded-full px-3 text-[11.5px] font-[800]"
              style={{ background: 'rgba(180,83,9,0.10)', color: palette.amber[700], boxShadow: 'inset 0 0 0 1px rgba(180,83,9,0.22)' }}>
              Review <ChevronRight size={12} />
            </span>
          </button>
        )}
      </div>
    </Glass>
  );
}

/** The day's progress as an Apple-style activity ring: done out of the day. */
function DayRing({ done, total, reduce }: { done: number; total: number; reduce: boolean }) {
  const gid = useId();
  const size = 46;
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <span className="relative flex shrink-0 items-center justify-center" role="img"
      aria-label={`${done} of ${total} sessions done today`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={ringStops[0]} />
            <stop offset="100%" stopColor={ringStops[1]} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ringTrack} strokeWidth={stroke} />
        <m.circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={`url(#${gid})`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - frac) }}
          transition={{ duration: reduce ? 0 : 0.9, ease: EASE }}
        />
      </svg>
      <span className="absolute text-[11px] font-[820] tabular-nums tracking-[-0.02em]" style={{ color: C.ink }}>
        {done}/{total}
      </span>
    </span>
  );
}

// ─── Section 8 — Renewals Due ──────────────────────────────────────────────────
function RenewalsDue({ ops, loading, failed, onRetry }: {
  ops: OpsData | null | undefined; loading: boolean;
  /** The ops read itself failed and there is no earlier answer to show. */
  failed?: boolean; onRetry?: () => void;
}) {
  const renewals = ops?.renewals_due ?? [];
  if (failed) {
    return (
      <Glass className="flex items-center gap-3 px-4 py-3" wash={C.warning}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
          style={{ background: rgba(C.warning, 0.12), color: C.warningText }}>
          <AlertTriangle size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>Renewals Due</h3>
          <p className="mt-0.5 text-[11.5px] font-[600]" style={{ color: C.ink }}>
            Renewals didn&apos;t load — don&apos;t assume none are due.
          </p>
        </div>
        {onRetry && (
          <button type="button" onClick={onRetry}
            className="inline-flex h-9 shrink-0 items-center rounded-full px-3 text-[11.5px] font-[750] transition active:scale-[0.98]"
            style={{ background: 'rgba(255,255,255,0.9)', color: C.warningText, border: `1px solid ${rgba(C.warning, 0.3)}` }}>
            Try again
          </button>
        )}
      </Glass>
    );
  }
  // Same rule as the AI Coach row: an empty list is one line, not a panel.
  if (!loading && renewals.length === 0) {
    return (
      <Glass className="flex items-center gap-3 px-4 py-3" wash={C.success}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
          style={{ background: rgba(C.success, 0.10), color: C.successText }}>
          <CheckCircle2 size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>Renewals Due</h3>
          <p className="mt-0.5 text-[11.5px] font-[600]" style={{ color: C.muted }}>None in the next 7 days.</p>
        </div>
      </Glass>
    );
  }
  return (
    <Glass className="p-4 sm:p-5 flex flex-col" wash={C.warning}>
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[12px] text-white shrink-0"
            style={{ background: `linear-gradient(135deg, ${C.warning}, ${palette.amber[400]})`, boxShadow: `0 5px 12px ${C.warning}40` }}>
            <CalendarClock size={14} />
          </span>
          <div>
            <h3 className="text-[14px] sm:text-[15px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>Renewals Due</h3>
            <p className="text-[11px] font-[500]" style={{ color: C.muted }}>Next 7 days</p>
          </div>
        </div>
        {renewals.length > 0 && (
          <span className="rounded-full px-2 py-0.5 text-[10.5px] font-[700]"
            style={{ background: `${C.warning}18`, color: C.warningText }}>{renewals.length}</span>
        )}
      </div>

      {loading && !ops && <div className="space-y-2">{[1,2,3].map(i=><div key={i} className="rounded-[13px] p-2.5" style={{ background: 'rgba(15,23,42,0.03)' }}><Skel h="h-3" w="w-28" /></div>)}</div>}

      {renewals.length > 0 && (
        <div className="space-y-2" style={{ maxHeight: 280, overflowY: 'auto' }}>
          {renewals.map((r, i) => {
            const urgent = r.days_left <= 2;
            const color = urgent ? C.danger : r.days_left <= 5 ? C.warningText : C.primary;
            // One tap to the client, one to the conversation. A renewal list
            // that only opens a profile makes the trainer take three taps for
            // the thing the list is for.
            const contact = { id: r.id, name: r.name, mobile: r.mobile };
            const tel = telLink(contact);
            const wa = whatsappLink(contact,
              `Hi ${r.name.split(' ')[0]} — your PT package is due for renewal ${
                r.days_left === 0 ? 'today' : `in ${r.days_left} day${r.days_left === 1 ? '' : 's'}`
              }. Shall we plan the next block?`);
            return (
              <m.div key={r.id}
                initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className="flex items-center gap-1.5 rounded-[13px] p-2.5"
                style={{ background: `${color}09`, border: `1px solid ${color}1f` }}>
                <Link href={`/pt-os/clients/${r.id}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ outlineColor: color }}>
                  <ClientAvatar
                    name={r.name}
                    photoUrl={r.photo_url}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-[10px] font-[820] text-white"
                    style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)` }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11.5px] font-[720] truncate" style={{ color: C.ink }}>{r.name}</p>
                    <p className="text-[10.5px] font-[500] truncate" style={{ color: C.muted }}>
                      {r.trainer_name ?? '—'} · {r.package_type ?? 'PT'}
                    </p>
                  </div>
                </Link>
                <div className="flex flex-col items-end shrink-0">
                  <span className="text-[11px] font-[800] tabular-nums" style={{ color }}>
                    {r.days_left === 0 ? 'Today!' : `${r.days_left}d`}
                  </span>
                  {r.balance_amount > 0 && (
                    <span className="text-[10.5px] font-[640]" style={{ color: C.danger }}>{fmtCompact(r.balance_amount)} due</span>
                  )}
                </div>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer"
                    aria-label={`WhatsApp ${r.name} about renewal`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-[0.96]"
                    style={{ background: rgba(palette.emerald[500], 0.12), color: 'var(--success-text)' }}>
                    <MessageCircle size={16} aria-hidden />
                  </a>
                )}
                {tel && (
                  <a href={tel}
                    aria-label={`Call ${r.name} about renewal`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-[0.96]"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                    <Phone size={15} aria-hidden />
                  </a>
                )}
              </m.div>
            );
          })}
        </div>
      )}
    </Glass>
  );
}

// ─── Section 10 — Session Activity ─────────────────────────────────────────────
function SessionActivity({ ops, loading }: { ops: OpsData | null | undefined; loading: boolean }) {
  const stats = ops?.session_stats;
  const trainerSessions = ops?.trainer_sessions ?? [];
  const completionRate = stats && stats.this_month_total > 0
    ? (stats.this_month_completed / stats.this_month_total) * 100 : null;
  const momDelta = stats && stats.last_month_completed_to_date > 0
    ? ((stats.this_month_completed - stats.last_month_completed_to_date)
      / stats.last_month_completed_to_date) * 100
    : null;
  const maxCompleted = Math.max(...trainerSessions.map(t => t.completed), 1);
  // A solo studio has nobody to compare against, and "Unassigned" is not a
  // person — it is the SQL label for a session whose client had no trainer on
  // record. Rendering that as "Unassigned 11 done · Abhishek 0 done" blames
  // the trainer for work they did. Show the breakdown only when there are two
  // named trainers, or when the one named trainer and the unassigned bucket
  // both hold completed work.
  const namedTrainers = trainerSessions.filter((t) => t.trainer_name !== 'Unassigned');
  const showTrainerBreakdown = namedTrainers.length > 1
    || (namedTrainers.length === 1
      && namedTrainers[0].completed > 0
      && trainerSessions.length > 1);

  return (
    <Glass className="p-4 sm:p-5" wash={palette.emerald[500]}>
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[12px] text-white shrink-0"
            style={{ background: `linear-gradient(135deg, ${C.success}, ${palette.emerald[400]})`, boxShadow: `0 5px 12px ${C.success}40` }}>
            <Activity size={14} />
          </span>
          <div>
            <h3 className="text-[14px] sm:text-[15px] font-[780] tracking-[-0.01em]" style={{ color: C.ink }}>Session Activity</h3>
            <p className="text-[11px] font-[500]" style={{ color: C.muted }}>Workouts logged this month</p>
          </div>
        </div>
        {momDelta !== null && (
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <TrendBadge pct={momDelta} />
            {/* The comparison is equal-period: this month so far against last
                month up to the same day. Unlabelled, the same percentage read
                as a full-month comparison and distorted a normal month. */}
            <span className="text-[9.5px] font-[600]" style={{ color: C.muted }}>
              vs same point last mo.
            </span>
          </div>
        )}
      </div>

      {loading && !ops && <div className="space-y-2">{[1,2,3].map(i=><Skel key={i} h="h-10" r="rounded-[12px]" />)}</div>}

      {stats && (
        <>
          {/* Three counts off the workout log — sessions STARTED this month,
              the subset FINISHED, and last month's finished total up to the
              same day, so the tile and the badge share one basis.

              They used to come off pt_sessions, the booking diary, where
              nothing ever moves a row past 'scheduled': Done and Last month
              were counting a status no code path writes, so both read 0 next
              to a real Total however many workouts the studio ran. Finishing a
              workout sets workout_sessions.status, which is where these count
              from now.

              Number in ink, label muted, hue only on the marker beside it —
              a 20px figure set in a tint of its own colour was the least
              readable text on the card. */}
          <div className="grid grid-cols-3 gap-2 mb-3.5">
            {[
              { label: 'Total',    value: stats.this_month_total,     color: C.primary },
              { label: 'Done',     value: stats.this_month_completed, color: C.success },
              { label: 'Last mo. to date', value: stats.last_month_completed_to_date, color: palette.indigo[700] },
            ].map(t => (
              <div key={t.label} className="rounded-[13px] p-2.5" style={{ background: `${t.color}0f` }}>
                <p className="mb-0.5 flex items-center gap-1 text-[10.5px] font-[700] uppercase tracking-[0.06em]" style={{ color: C.muted }}>
                  <span className="h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
                  {t.label}
                </p>
                <p className="text-[20px] font-[860] tracking-[-0.02em] tabular-nums" style={{ color: C.ink }}>{t.value}</p>
              </div>
            ))}
          </div>

          {completionRate !== null && (
            <div className="mb-4">
              <div className="flex justify-between mb-1.5">
                <span className="text-[11px] font-[650]" style={{ color: C.muted }}>Completion rate</span>
                <span className="text-[11px] font-[750]" style={{ color: C.successText }}>{completionRate.toFixed(0)}%</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: `${C.success}18` }}>
                <m.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${C.success}, ${palette.emerald[400]})` }}
                  initial={{ width: 0 }} animate={{ width: `${completionRate}%` }}
                  transition={{ duration: 0.8, ease: [0.16,1,0.3,1] }} />
              </div>
            </div>
          )}

          {showTrainerBreakdown && (
            <div className="space-y-2.5">
              <p className="text-[11px] font-[700] uppercase tracking-[0.08em]" style={{ color: C.muted }}>By Trainer</p>
              {trainerSessions.map((t, i) => {
                const color = TRAINER_COLORS[i % TRAINER_COLORS.length];
                const pct = (t.completed / maxCompleted) * 100;
                return (
                  <m.div key={t.trainer_name}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.06 }}>
                    <div className="mb-1 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <span className="min-w-0 flex-1 truncate text-[11.5px] font-[640]" style={{ color: C.ink }}>{t.trainer_name}</span>
                      <div className="ml-auto flex items-center gap-x-1.5 text-[10.5px] font-[650]">
                        <span style={{ color: C.successText }}>{t.completed} done</span>
                        {t.scheduled > 0 && <span style={{ color: C.primary }}>{t.scheduled} booked</span>}
                        {t.missed > 0 && <span style={{ color: C.warningText }}>{t.missed} missed</span>}
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: `${color}15` }}>
                      <m.div className="h-full rounded-full" style={{ background: color }}
                        initial={{ width: 0 }} animate={{ width: `${pct}%` }}
                        transition={{ delay: 0.2 + i*0.06, duration: 0.55, ease: [0.16,1,0.3,1] }} />
                    </div>
                  </m.div>
                );
              })}
            </div>
          )}
        </>
      )}
    </Glass>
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
          well before the first card. */}
      <div className="pointer-events-none fixed inset-0" style={{ zIndex: 0 }}>
        <div className="absolute inset-0"
          style={{ background: 'radial-gradient(ellipse 68% 50% at 6% -8%, rgba(163,55,87,0.20) 0%, transparent 66%), radial-gradient(ellipse 60% 46% at 94% -10%, rgba(56,189,248,0.16) 0%, transparent 68%), radial-gradient(ellipse 54% 42% at 50% 6%, rgba(245,158,11,0.12) 0%, transparent 70%), radial-gradient(ellipse 52% 42% at 88% 88%, rgba(16,185,129,0.09) 0%, transparent 62%), radial-gradient(ellipse 48% 38% at 8% 92%, rgba(163,55,87,0.08) 0%, transparent 58%)' }} />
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
          ['--border' as string]: 'rgba(148,163,184,0.30)',
          ['--border-2' as string]: 'rgba(148,163,184,0.42)',
          ['--bg-subtle' as string]: 'rgba(148,163,184,0.14)',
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
            {/* 1 — Hero header. Centered billboard: greeting, studio, date. */}
            <HeroHeader coach={coach} studioName={studioName} />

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
                            tone={{ wash: palette.indigo[500], ink: 'var(--text-brand)', chart: 'var(--text-brand)' }}
                            className="col-span-2 aspect-auto lg:col-span-1" />
                          <StatCard icon={<Wallet size={17} />} label="PT Revenue" value={fmtCompact(d.total_monthly_pt_revenue)}
                            sub="this month" delay={0.05} href="/insights/revenue" trend={revTrend} pct={revMoM} format={fmtINR}
                            tone={{ wash: palette.amber[500], ink: 'var(--warning-text)', chart: 'var(--warning-text)' }} />
                          {/* The Commission card (coach payouts) went with the
                              multi-coach model; a studio is one trainer, so
                              there is no one to pay. */}
                          <StatCard icon={<Gauge size={17} />} label="Active Share" value={activeSharePct !== null ? `${activeSharePct.toFixed(0)}%` : '—'}
                            sub={`${d.active_pt_clients} of ${d.active_pt_clients + d.expired_clients} still active · true renewal on Insights`} delay={0.15} href="/insights/renewal"
                            tone={{ wash: palette.emerald[500], ink: 'var(--success-text)', chart: 'var(--success-text)' }} />
                        </div>
                      </div>
                    </div>

                    {/* Renewals due. Full width of the month column: a name,
                        a term and a phone number need the room. */}
                    <RenewalsDue ops={o} loading={ops.loading}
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
                    <SessionActivity ops={o} loading={ops.loading} />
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
