'use client';

// What the client profile tells a trainer, instead of making them remember it.
//
// ── What this replaces ─────────────────────────────────────────────────────
//
// Three donuts and a lifetime total. A donut of "activity mix" answers a
// question nobody asks — a trainer does not want the ratio of payments to
// check-ins, they want to know whether this person's term lapses next week and
// whether anyone has weighed them since March. That was all derivable from
// data already on the screen and none of it was said out loud, so it lived in
// somebody's head.
//
// ── Bars, not rings ────────────────────────────────────────────────────────
//
// A ring is a good shape for a share of a whole and a bad one for progress
// toward a target: you cannot see at a glance whether 68% is ahead of or
// behind where it should be, and there is nowhere to put the two numbers that
// make it mean anything. A bar has a start, an end, and room underneath for
// "started 80, now 73.2, target 70".
//
// ── Nothing is shown that was not measured ────────────────────────────────
//
// Every card here renders an explicit empty state rather than a zero. A zero
// in a progress bar and "nobody has recorded this" look identical, and the
// second one is an instruction to go and measure something.

import { useState } from 'react';
import Link from 'next/link';
import { m, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle, ChevronRight, Target, Trophy, Sparkles, Info, RefreshCw,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cardSurface } from '@/components/ui/Card';
import { fmtDateMedium } from '@/lib/format';
import { amber, indigo, emerald, rgba } from '@/lib/palette';
import { stateTone, type StateToneStyle } from '@/lib/state-tone';
import type {
  ClientSnapshot as Snapshot, ClientAlert, ClientGoalProgress, ClientPr, CoachInsight,
} from '@/lib/api';

const EASE = [0.16, 1, 0.3, 1] as const;

const TONE: Record<string, StateToneStyle> = {
  critical: stateTone.danger,
  warning: stateTone.warning,
  info: stateTone.info,
};

export type SnapshotState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; snapshot: Snapshot };

export interface ClientSnapshotProps {
  clientId: string;
  state: SnapshotState;
  onRetry: () => void;
}

/** Shape is read, not trusted: a partial payload degrades to empty cards. */
export function normaliseSnapshot(data: Snapshot): Snapshot {
  return {
    alerts: Array.isArray(data.alerts) ? data.alerts : [],
    goal: data.goal && typeof data.goal === 'object' ? data.goal : { present: false },
    prs: Array.isArray(data.prs) ? data.prs : [],
    coach: Array.isArray(data.coach) ? data.coach : [],
    recovery: data.recovery && typeof data.recovery === 'object' ? data.recovery : { present: false, weeks: [] },
    baseline_done: data.baseline_done === true,
  };
}

export default function ClientSnapshot({ clientId, state, onRetry }: ClientSnapshotProps) {
  // A skeleton, not a spinner: this section loads after the page around it,
  // so placeholders in the shape of the cards say "still coming" without
  // looking like the whole page is reloading.
  if (state.status === 'loading') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading client summary">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[52px] rounded-[14px]" />)}
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Skeleton className="h-[168px] rounded-[24px]" />
          <Skeleton className="h-[168px] rounded-[24px]" />
        </div>
        <Skeleton className="h-[118px] rounded-[24px]" />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-[16px] px-4 py-3"
        style={{ background: stateTone.danger.bg, border: `1px solid ${stateTone.danger.border}`, color: stateTone.danger.fg }}>
        <AlertTriangle size={16} className="shrink-0" />
        <p className="min-w-0 flex-1 text-[12.5px] font-[650] leading-snug">
          Could not load what needs attention. {state.message}
        </p>
        <button type="button" onClick={onRetry}
          className="flex h-[44px] items-center gap-1.5 rounded-[12px] px-3.5 text-[12px] font-[750]"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
          <RefreshCw size={13} /> Retry
        </button>
      </div>
    );
  }

  const snap = state.snapshot;
  return (
    <div className="space-y-3">
      <AttentionStrip alerts={snap.alerts} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <GoalCard goal={snap.goal} clientId={clientId} />
        <CoachCard insights={snap.coach} clientId={clientId} />
      </div>
      <PrCard prs={snap.prs} clientId={clientId} />
    </div>
  );
}

/**
 * The row a trainer reads first.
 *
 * Ordered by severity, because the order is a claim about what to look at —
 * a lapsing term outranks a kilo of weight change. Each one links to the
 * screen where it gets dealt with; an alert you cannot act on is a nag.
 */
function AttentionStrip({ alerts }: { alerts: ClientAlert[] }) {
  const reduce = useReducedMotion();
  if (!alerts.length) {
    return (
      <div className="flex items-center gap-2.5 rounded-[16px] px-4 py-3"
        style={{ background: stateTone.success.bg, border: `1px solid ${stateTone.success.border}` }}>
        <Info size={15} style={{ color: stateTone.success.fg }} />
        <p className="text-[12px] font-[680]" style={{ color: stateTone.success.fg }}>
          No alerts right now.
        </p>
      </div>
    );
  }

  return (
    <div>
      <SectionHeading icon={<AlertTriangle size={14} style={{ color: amber[600] }} />}
        tint={rgba(amber[600], 0.12)} border={rgba(amber[600], 0.2)}
        title={`Needs attention · ${alerts.length}`} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {alerts.map((a, i) => {
          const tone = TONE[a.severity] ?? TONE.info;
          const body = (
            <>
              <span className="shrink-0 text-[13px] leading-none" aria-hidden>⚠</span>
              <span className="min-w-0">
                <span className="block text-[12px] font-[750] leading-tight">{a.label}</span>
                {a.detail && (
                  <span className="mt-0.5 block text-[12px] font-[600]">{a.detail}</span>
                )}
              </span>
              {a.href && <ChevronRight size={13} className="ml-auto shrink-0 opacity-60" />}
            </>
          );
          const className = 'flex min-h-[44px] w-full items-center gap-2 rounded-[14px] px-3 py-2 text-left';
          const style = { background: tone.bg, border: `1px solid ${tone.border}`, color: tone.fg };
          return (
            <m.div key={a.id}
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 * i, duration: 0.26, ease: EASE }}>
              {a.href
                ? <Link href={a.href} className={className} style={style}>{body}</Link>
                : <div className={className} style={style}>{body}</div>}
            </m.div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The goal, as a bar.
 *
 * The percentage is only drawn when the server could compute one. With no
 * starting weight on file there is no denominator, and a bar rendered against
 * a guessed baseline is worse than no bar — it looks measured.
 */
function GoalCard({ goal, clientId }: { goal: ClientGoalProgress; clientId: string }) {
  if (!goal?.present) {
    return (
      <Card title="Goal" icon={<Target size={16} />} from={emerald[500]} to={emerald[600]}>
        <Empty
          text="No goal set for this client yet."
          action={{ label: 'Set a goal', href: `/pt-os/goals?client_id=${clientId}` }}
        />
      </Card>
    );
  }

  const label = goal.goal_type
    ? String(goal.goal_type).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
    : 'Goal';
  const pct = typeof goal.pct === 'number' ? goal.pct : null;
  const reached = pct !== null && pct >= 100;
  // A delta is only good news when it moves toward the target: a loss goal
  // improves on a negative delta, a gain goal on a positive one. Zero is not
  // progress, and a step away is not success.
  const moved = goal.delta_kg != null && goal.delta_kg !== 0;
  const towardTarget = moved && goal.start_kg != null && goal.target_kg != null
    && Math.sign(goal.target_kg - goal.start_kg) === Math.sign(goal.delta_kg as number);

  return (
    <Card title="Goal" icon={<Target size={16} />} from={emerald[500]} to={emerald[600]}
      right={pct !== null
        ? <span className="shrink-0 text-[20px] font-[860] tabular-nums leading-none"
            style={{ color: reached ? 'var(--success-text)' : 'var(--text-primary)' }}>{pct}%</span>
        : null}>
      <p className="text-[14px] font-[800] tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>
        {label}
        {goal.target_kg != null && (
          <span className="ml-1.5 text-[12px] font-[650]" style={{ color: 'var(--text-muted)' }}>
            → {goal.target_kg} kg
          </span>
        )}
      </p>

      {pct !== null ? (
        <>
              <Bar pct={pct} colour={reached ? 'var(--success)' : 'var(--brand)'} />
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <Stat label="Started" value={goal.start_kg != null ? `${goal.start_kg} kg` : '—'} />
            <Stat label="Current" value={goal.current_kg != null ? `${goal.current_kg} kg` : '—'}
              accent={moved ? `${goal.delta_kg! > 0 ? '+' : ''}${goal.delta_kg} kg` : null}
              accentColor={towardTarget ? 'var(--success-text)' : 'var(--warning-text)'} />
            <Stat label="To go" value={goal.remaining_kg != null ? `${Math.abs(goal.remaining_kg)} kg` : '—'} />
          </div>
        </>
      ) : (
        // Said plainly. "0%" here would be a claim about the client rather
        // than about the record.
        <Empty
          text={goal.target_kg == null
            ? 'No target weight on this goal, so there is nothing to measure against.'
            : 'No starting weight on file, so progress cannot be worked out yet.'}
          action={{ label: 'Record a measurement', href: `/pt-os/assessment?client_id=${clientId}` }}
        />
      )}

      {goal.target_date && (
        <p className="mt-2.5 text-[12px] font-[620]" style={{ color: 'var(--text-muted)' }}>
          Target date {fmtDateMedium(goal.target_date)}
        </p>
      )}
    </Card>
  );
}

/**
 * Coaching prompts. Each carries the reading it came from.
 *
 * The lines shown on load are DERIVED — rules over this client's own readings,
 * true without anything having to be generated. "Ask the AI coach" hands those
 * same readings to a model and asks it to interpret them.
 *
 * The model may interpret; it may not supply facts. The server drops any line
 * it returns without a citation, and falls back to these derived prompts if it
 * is unavailable — so this card never empties and never shows a claim nobody
 * can trace.
 */
function CoachCard({ insights, clientId }: { insights: CoachInsight[]; clientId: string }) {
  const [lines, setLines] = useState<CoachInsight[]>(insights);
  const [source, setSource] = useState<'derived' | 'ai'>('derived');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const ask = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const { data } = await api.pt.coach(clientId);
      const got = Array.isArray(data?.insights) ? data.insights : [];
      if (got.length) {
        setLines(got);
        setSource(data.source === 'ai' ? 'ai' : 'derived');
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="AI Coach" icon={<Sparkles size={16} />} from={indigo[500]} to={indigo[500]}
      right={source === 'ai'
        ? (
          <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-[800] uppercase tracking-wider"
            style={{ background: stateTone.info.bg, color: stateTone.info.fg }}>AI</span>
        )
        : null}>
      {lines.length === 0 ? (
        <Empty text="Not enough recorded yet to say anything useful. Log a session or take a measurement." />
      ) : (
        <div className="space-y-2">
          {lines.map((c) => (
            <div key={c.id} className="rounded-[12px] px-3 py-2.5"
              style={{
                background: c.tone === 'good' ? stateTone.success.bg : stateTone.warning.bg,
                border: `1px solid ${c.tone === 'good' ? stateTone.success.border : stateTone.warning.border}`,
              }}>
              <p className="text-[12px] font-[680] leading-snug" style={{ color: 'var(--text-primary)' }}>
                {c.text}
              </p>
              {/* Traceable on purpose: a prompt a trainer cannot check is one
                  they cannot overrule, and these are suggestions, not orders. */}
              <p className="mt-1 text-[12px] font-[620]" style={{ color: 'var(--text-muted)' }}>{c.because}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={ask}
          disabled={busy}
          className="flex h-[44px] items-center gap-1.5 rounded-[12px] px-3.5 text-[12px] font-[750] disabled:opacity-60"
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--info-lo)' }}
        >
          <Sparkles size={13} className={busy ? 'animate-pulse' : undefined} />
          {busy ? 'Reading their file…' : source === 'ai' ? 'Ask again' : 'Ask the AI coach'}
        </button>
        {failed && (
          <span className="text-[12px] font-[620]" style={{ color: 'var(--text-muted)' }}>
            Could not reach the coach — the notes above still stand.
          </span>
        )}
      </div>
    </Card>
  );
}

/** The number a trainer gets asked for. */
function PrCard({ prs, clientId }: { prs: ClientPr[]; clientId: string }) {
  return (
    <Card title="Personal records" icon={<Trophy size={16} />} from={amber[500]} to={amber[600]}>
      {prs.length === 0 ? (
        <Empty
          text="No records logged yet. They appear here as soon as a set beats what came before."
          action={{ label: 'Open the workout log', href: `/pt-os/clients/${clientId}/workout-log` }}
        />
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {prs.map((p) => (
            <div key={p.exercise} className="rounded-[14px] px-3 py-2.5"
              style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
              <p className="text-[12px] font-[700] uppercase leading-tight tracking-wide"
                style={{
                  color: 'var(--text-muted)',
                  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}
                title={p.exercise}>{p.exercise}</p>
              <p className="mt-1 text-[18px] font-[860] tabular-nums leading-none"
                style={{ color: 'var(--text-primary)' }}>
                {p.weight_kg}<span className="text-[12px] font-[700]"> kg</span>
              </p>
              <p className="mt-1 text-[12px] font-[620]" style={{ color: 'var(--text-muted)' }}>
                {[p.reps != null ? `× ${p.reps}` : null, p.achieved_on ? fmtDateMedium(p.achieved_on) : null].filter(Boolean).join(' · ')}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ── Shared pieces ───────────────────────────────────────────────────────── */

/** A placeholder in the shape of the thing that is coming. */
function Skeleton({ className }: { className: string }) {
  return (
    <div className={`animate-pulse ${className}`}
      style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }} />
  );
}

function Bar({ pct, colour }: { pct: number; colour: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg-subtle)' }}
      role="progressbar" aria-label="Goal progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <m.div
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, ease: EASE }}
        className="h-full rounded-full"
        style={{ background: `linear-gradient(90deg, ${colour}, color-mix(in srgb, ${colour} 73.33%, transparent))` }}
      />
    </div>
  );
}

function Stat({ label, value, accent, accentColor = 'var(--success-text)' }: {
  label: string; value: string; accent?: string | null; accentColor?: string;
}) {
  return (
    <div>
      <p className="text-[12px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>{label}</p>
      <p className="mt-0.5 text-[13px] font-[800] tabular-nums" style={{ color: 'var(--text-primary)' }}>{value}</p>
      {accent && <p className="text-[12px] font-[700]" style={{ color: accentColor }}>{accent}</p>}
    </div>
  );
}

function Card({
  title, icon, from, to, right, children,
}: {
  title: string; icon: React.ReactNode; from: string; to: string;
  right?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div
      className="rounded-[24px] p-4 sm:p-5"
      style={{ ...cardSurface }}>
      {/* The page's own card header: a gradient chip with a coloured shadow and
          a rule under the title. The first cut used flat pastel squares and a
          smaller radius, which read as a different product bolted onto this one. */}
      <div className="mb-3.5 flex items-center gap-2.5 pb-3.5" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
          style={{ background: `linear-gradient(135deg, ${from}, ${to})`, boxShadow: `0 3px 12px color-mix(in srgb, ${from} 27.06%, transparent)` }}>
          <span className="text-white">{icon}</span>
        </div>
        <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-[740]" style={{ color: 'var(--text-primary)' }}>{title}</h2>
        {right}
      </div>
      {children}
    </div>
  );
}

function SectionHeading({
  icon, title, tint, border,
}: { icon: React.ReactNode; title: string; tint: string; border: string }) {
  return (
    <div className="mb-2.5 flex items-center gap-2.5">
      <div className="flex h-8 w-8 items-center justify-center rounded-[10px]"
        style={{ background: tint, border: `1px solid ${border}` }}>{icon}</div>
      <h2 className="text-[13.5px] font-[740]" style={{ color: 'var(--text-primary)' }}>{title}</h2>
    </div>
  );
}

/** An empty state that says what to do, not just that there is nothing. */
function Empty({ text, action }: { text: string; action?: { label: string; href: string } }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="max-w-[42ch] text-[12px]" style={{ color: 'var(--text-muted)' }}>{text}</p>
      {action && (
        <Link href={action.href}
          className="flex h-[44px] items-center gap-1 rounded-[10px] px-3 text-[12px] font-[720]"
          style={{ color: 'var(--brand)' }}>
          {action.label} <ChevronRight size={12} />
        </Link>
      )}
    </div>
  );
}
