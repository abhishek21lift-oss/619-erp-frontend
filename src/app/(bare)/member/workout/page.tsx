'use client';
/**
 * Member — My programme.
 *
 * The programmes the trainer assigned, current first, for the week the client
 * has reached, one card per training day with today's day opened first. A
 * trainer can deliberately keep a second block active (`keep_existing`), so
 * every live programme is shown and the first is marked current. The trainer
 * writes the plan; the member can train through a day of it (or repeat a past
 * session) in the guided workout, which logs the sets as they go — see
 * WorkoutLauncher / GuidedWorkout.
 *
 * From /api/me/workout, scoped server-side to the signed-in client.
 */

import { useEffect, useMemo, useState } from 'react';
import { m } from 'framer-motion';
import { ChevronDown, Dumbbell, Timer } from 'lucide-react';
import Guard from '@/components/Guard';
import MemberShell from '@/components/member/MemberShell';
import SessionHistory from '@/components/member/SessionHistory';
import {
  Card, EmptyState, LoadError, MC, PageSkeleton, PageTitle, Section, EASE, longDate,
} from '@/components/member/MemberUI';
import { api } from '@/lib/api';
import type { MeSession, MeWorkoutExercise, MeWorkoutPlan, MeWorkoutSession } from '@/lib/api';
import { rgba } from '@/lib/palette';
import WorkoutLauncher from '@/components/member/WorkoutLauncher';
import { describePrescription, trackingKind } from '@/lib/training-tracking';
import { protocolLines } from '@/lib/workoutProtocol';

const DAY_NAMES = ['Anytime', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "muscle_gain" → "Muscle gain". */
function sentence(v: string): string {
  const t = v.replace(/_/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** 1 = Monday … 7 = Sunday, matching workout_exercises.day_of_week. */
function todayIso(): number {
  const d = new Date().getDay();
  return d === 0 ? 7 : d;
}

/** Weekday of the studio's YYYY-MM-DD, without letting the device's zone shift it. */
function dayOfDate(ymd: string | null | undefined): number | null {
  if (!ymd) return null;
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getUTCDay();
  return day === 0 ? 7 : day;
}

export default function MemberWorkoutPage() {
  return (
    <Guard role="member">
      <MemberShell>
        <WorkoutBody />
      </MemberShell>
    </Guard>
  );
}

function WorkoutBody() {
  const [plans, setPlans] = useState<MeWorkoutPlan[] | null>(null);
  const [allowSelfWorkout, setAllowSelfWorkout] = useState(false);
  const [openSession, setOpenSession] = useState<MeWorkoutSession | null>(null);
  const [studioToday, setStudioToday] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // Sessions load on their own: a failure there must not blank the programme,
  // so it only hides the history section.
  const [sessions, setSessions] = useState<MeSession[]>([]);

  const loadSessions = () => api.me.sessions()
    .then((r) => setSessions(r.data ?? []))
    .catch(() => setSessions([]));

  const loadWorkout = () => api.me.workout()
    .then((r) => {
      setPlans(r.data ?? []);
      setAllowSelfWorkout(r.allow_self_workout === true);
      setOpenSession(r.open_session ?? null);
      setStudioToday(r.today ?? null);
    })
    .catch(() => setFailed(true));

  useEffect(() => {
    let alive = true;
    api.me.workout()
      .then((r) => {
        if (!alive) return;
        setPlans(r.data ?? []);
        setAllowSelfWorkout(r.allow_self_workout === true);
        setOpenSession(r.open_session ?? null);
        setStudioToday(r.today ?? null);
      })
      .catch(() => { if (alive) setFailed(true); });
    api.me.sessions()
      .then((r) => { if (alive) setSessions(r.data ?? []); })
      .catch(() => { if (alive) setSessions([]); });
    return () => { alive = false; };
  }, []);

  if (failed) return <><PageTitle accent="workout" icon={<Dumbbell size={20} />} title="My programme" /><LoadError what="programme" /></>;
  if (!plans) return <PageSkeleton />;

  const today = dayOfDate(studioToday) ?? todayIso();

  const gated = !allowSelfWorkout && !openSession;
  const note = gated ? (
    <p className="mb-4 rounded-[14px] px-3.5 py-3 text-[12px] leading-relaxed"
      style={{ background: 'var(--bg-subtle)', color: MC.muted }}>
      Your trainer controls self workouts. Ask them to enable it.
    </p>
  ) : null;

  if (plans.length === 0) {
    return (
      <>
        <PageTitle accent="workout" icon={<Dumbbell size={20} />} title="My programme" />
        {note}
        <WorkoutLauncher plans={[]} sessions={sessions} allowSelfWorkout={allowSelfWorkout}
          openSession={openSession} today={today}
          onSaved={() => { void loadWorkout(); void loadSessions(); }} />
        <div className="mb-5">
          <EmptyState
            icon={<Dumbbell size={20} />}
            title="No programme yet"
            body="When your trainer assigns your programme, your exercises for each training day will appear here."
          />
        </div>
        <SessionHistory sessions={sessions} today={studioToday} />
      </>
    );
  }

  return (
    <>
      <PageTitle accent="workout" icon={<Dumbbell size={20} />} title="My programme"
 />
      {note}
      <WorkoutLauncher plans={plans} sessions={sessions} allowSelfWorkout={allowSelfWorkout}
        openSession={openSession} today={today}
        onSaved={() => { void loadWorkout(); void loadSessions(); }} />
      {plans.map((p, i) => (
        <PlanBlock
          key={p.assignment_id}
          plan={p}
          titled={plans.length > 1}
          current={plans.length > 1 && i === 0}
          today={today}
        />
      ))}
      <SessionHistory sessions={sessions} today={studioToday}
        onChanged={() => { void loadWorkout(); void loadSessions(); }} />
    </>
  );
}

/** `titled`: name the section after the plan only when there is more than one — otherwise the page title already says it. */
function PlanBlock({ plan, titled, current = false, today }: { plan: MeWorkoutPlan; titled: boolean; current?: boolean; today: number }) {
  const firstOpen = useMemo(() => {
    const days = plan.days.map((d) => d.day_of_week);
    return days.includes(today) ? today : days[0];
  }, [plan.days, today]);
  const [open, setOpen] = useState<number | undefined>(firstOpen);

  const facts = [
    current ? 'Current programme' : null,
    plan.current_week && plan.duration_weeks ? `Week ${plan.current_week} of ${plan.duration_weeks}`
      : plan.current_week ? `Week ${plan.current_week}` : null,
    plan.sessions_per_week ? `${plan.sessions_per_week}× a week` : null,
    plan.goal ? sentence(plan.goal) : null,
  ].filter(Boolean) as string[];

  return (
    <Section title={titled ? plan.name : 'This week'}
      aside={plan.end_date ? <span className="text-[10.5px] font-[600]" style={{ color: MC.muted }}>Ends {longDate(plan.end_date)}</span> : null}>
      {facts.length > 0 && (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {facts.map((f) => (
            <span key={f} className="rounded-full px-2.5 py-1 text-[11px] font-[650]"
              style={{ background: rgba(MC.primary, 0.08), color: MC.primaryText }}>{f}</span>
          ))}
        </div>
      )}
      {plan.description && (
        <p className="mb-2.5 text-[12.5px] leading-relaxed" style={{ color: MC.muted }}>{plan.description}</p>
      )}

      {(() => {
        const all: [string, string[]][] = [
          ['Warm-up', protocolLines(plan.warmup_protocol)],
          ['Mobility', protocolLines(plan.mobility_protocol)],
          ['Cool-down', protocolLines(plan.cooldown_protocol)],
        ];
        const protocols = all.filter(([, lines]) => lines.length > 0);
        if (protocols.length === 0) return null;
        return (
          <Card className="mb-2.5 p-4">
            <div className="space-y-2.5">
              {protocols.map(([heading, lines]) => (
                <div key={heading}>
                  <p className="text-[10px] font-[750] uppercase tracking-[0.08em]" style={{ color: MC.muted }}>{heading}</p>
                  <ul className="mt-1 space-y-0.5">
                    {lines.map((line, i) => (
                      <li key={`${heading}-${i}`} className="text-[12px] leading-relaxed" style={{ color: MC.ink }}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Card>
        );
      })()}

      {plan.days.length === 0 ? (
        <Card className="p-4">
          <p className="text-[12.5px]" style={{ color: MC.muted }}>
            Your trainer has not added exercises to this programme yet.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {plan.days.map((d) => {
            const isOpen = open === d.day_of_week;
            const isToday = d.day_of_week === today;
            return (
              <Card key={d.day_of_week}>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? undefined : d.day_of_week)}
                  aria-expanded={isOpen}
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-[750]" style={{ color: MC.ink }}>
                      {DAY_NAMES[d.day_of_week] ?? `Day ${d.day_of_week}`}
                      {isToday && (
                        <span className="ml-2 rounded-full px-2 py-0.5 align-middle text-[9.5px] font-[750] uppercase tracking-[0.08em]"
                          style={{ background: MC.primary, color: '#fff' }}>Today</span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11.5px] font-[550]" style={{ color: MC.muted }}>
                      {d.exercises.length} exercise{d.exercises.length === 1 ? '' : 's'}
                      {d.phase ? ` · ${d.phase.label}${d.phase.is_deload ? ' — deload' : ''}` : ''}
                    </p>
                  </div>
                  <ChevronDown size={16} className="shrink-0 transition-transform"
                    style={{ color: MC.muted, transform: isOpen ? 'rotate(180deg)' : undefined }} />
                </button>
                {isOpen && (
                  <m.ol
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, ease: EASE }}
                    className="border-t" style={{ borderColor: 'var(--border)' }}
                  >
                    {d.exercises.map((x, i) => <ExerciseRow key={`${x.name}-${i}`} x={x} n={i + 1} />)}
                  </m.ol>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </Section>
  );
}

function ExerciseRow({ x, n }: { x: MeWorkoutExercise; n: number }) {
  // A plank reads "3 × 45s", a carry "3 × 40 m @ 32 kg", a run "20 min · 3 km";
  // only a lift is described as sets × reps.
  const kind = trackingKind(x.tracking_mode);
  const main = kind === 'load_reps'
    ? [
        x.sets && x.reps ? `${x.sets} × ${x.reps}` : x.sets ? `${x.sets} sets` : x.reps ? `${x.reps} reps` : null,
        x.target_weight != null ? `${x.target_weight} kg` : null,
      ]
    : [describePrescription({
        kind, sets: x.sets, reps: x.reps, target_weight: x.target_weight,
        duration_seconds: x.target_duration_seconds, distance: x.target_distance, distance_unit: x.target_distance_unit,
      }) || null];
  const prescription = [
    ...main,
    x.rpe != null ? `RPE ${x.rpe}` : null,
    x.rir != null ? `RIR ${x.rir}` : null,
    x.tempo ? `Tempo ${x.tempo}` : null,
  ].filter(Boolean) as string[];

  return (
    <li className="flex gap-3 px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-[800] tabular-nums"
        style={{ background: 'var(--bg-subtle)', color: MC.ink }}>{n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-[700]" style={{ color: MC.ink }}>{x.name}</p>
        {prescription.length > 0 && (
          <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[12.5px] font-[650] tabular-nums" style={{ color: MC.primaryText }}>
            {prescription.map((part, i) => (
              <span key={part} className="whitespace-nowrap">{i > 0 && '· '}{part}</span>
            ))}
          </p>
        )}
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px]" style={{ color: MC.muted }}>
          {x.rest_seconds ? <span className="inline-flex items-center gap-1"><Timer size={11} /> Rest {x.rest_seconds}s</span> : null}
          {x.warmup_sets ? <span>{x.warmup_sets} warm-up {x.warmup_sets === 1 ? 'set' : 'sets'}</span> : null}
          {x.superset_group ? <span>Superset {x.superset_group}</span> : null}
          {x.equipment ? <span>{x.equipment}</span> : null}
        </div>
        {x.notes && <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: MC.muted }}>{x.notes}</p>}
        {x.cues && x.cues.length > 0 && (
          <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: MC.muted }}>
            <strong style={{ color: MC.ink }}>Cues:</strong> {x.cues.join(' · ')}
          </p>
        )}
        {x.alternatives && x.alternatives.length > 0 && (
          <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: MC.muted }}>
            <strong style={{ color: MC.ink }}>If this doesn&apos;t work:</strong>{' '}
            {x.alternatives.map((a) => (typeof a === 'string' ? a : a.name)).join(', ')}
          </p>
        )}
        {x.video_url && (
          <a href={x.video_url} target="_blank" rel="noopener noreferrer"
            className="mt-1 inline-block text-[11.5px] font-[700]" style={{ color: MC.primaryText }}>
            Watch how →
          </a>
        )}
      </div>
    </li>
  );
}

// ── Session history ──────────────────────────────────────────────────────────
//
// The sessions the trainer logged — what was actually done, not what was
// planned. Newest first, each one opening to its exercises and sets.
