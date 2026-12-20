'use client';

/**
 * Guided workout — the member trains through today's workout one exercise at
 * a time, and it is logged as they go.
 *
 *   • each exercise: the trainer's prescription, what they did last time, a
 *     demo if the library has one, and set rows pre-filled from last time
 *   • ticking a set starts the rest timer (the plan's rest, else 90 s) and
 *     buzzes the phone when it is time to go again
 *   • a set heavier than their best ever gets its moment on the spot
 *   • Finish sends the whole workout once; the summary shows the personal
 *     bests the SERVER found (the on-the-spot badge is only a hint)
 *
 * The workout in progress is saved on the phone after every change (see
 * workoutDraft.ts), so closing the app, locking the screen or losing signal
 * never costs a set. Closing asks whether to keep it for later or discard it.
 *
 * Full screen, above the member shell: while training, nothing else on the
 * screen should compete with the next set.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  Check, ChevronLeft, ChevronRight, Dumbbell, Flag, History, Loader2, Minus, Pause, Plus, Repeat, Search,
  Timer, Trophy, X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { LibraryExercise, MeWorkoutSession, MeWorkoutSummary } from '@/lib/api';
import { ExerciseMedia } from '@/components/fitness/ExerciseMedia';
import { ApiError } from '@/lib/http';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { palette, rgba } from '@/lib/palette';
import { EASE, MC } from './MemberUI';
import {
  DEFAULT_REST, beatsBest, clearDraft, exercisesDone, fmtKg, isLogged, loggedSetCount, num, saveDraft,
  nextExerciseIndex, supersetPartner, toLogInput, volumeOf, hasWork, setColumns,
  type DraftExercise, type DraftSet, type SetColumn, type SetField, type WorkoutDraft,
} from './workoutDraft';

const GOOD = palette.emerald[500];

/** Set labels the server understands; clicking the active one clears it. */
const SET_TYPES: Array<{ value: 'warmup' | 'dropset' | 'amrap'; label: string }> = [
  { value: 'warmup', label: 'Warm-up' },
  { value: 'dropset', label: 'Drop' },
  { value: 'amrap', label: 'AMRAP' },
];

type Phase = 'train' | 'saving' | 'done';
type SaveState = 'idle' | 'saving' | 'saved' | 'local';

export default function GuidedWorkout({
  initial,
  session,
  onClose,
  onSaved,
  onDiscarded,
}: {
  initial: WorkoutDraft;
  /** The server session this draft belongs to; null for a draft from before server sessions. */
  session: MeWorkoutSession | null;
  /** The screen closed — the draft may still be saved on the phone. */
  onClose: () => void;
  /** The workout reached the server. */
  onSaved?: (summary: MeWorkoutSummary) => void;
  /** The workout was discarded; the server session is no longer open. */
  onDiscarded?: () => void;
}) {
  const [draft, setDraft] = useState<WorkoutDraft>(initial);
  const [phase, setPhase] = useState<Phase>('train');
  const [summary, setSummary] = useState<MeWorkoutSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [picker, setPicker] = useState<{ mode: 'swap' | 'add'; index: number } | null>(null);
  const titleId = useId();

  // Keep the screen awake while a rest timer runs: on a phone the screen locks
  // a few seconds after the last tap, which suspends the timer's buzz exactly
  // when the member is waiting for it.
  useWakeLock(rest !== null && phase === 'train');

  // Every change is on the phone before the next tap.
  useEffect(() => { if (phase !== 'done') saveDraft(draft); }, [draft, phase]);

  // And, a moment later, on the server — so a new phone can resume it too.
  useEffect(() => {
    if (!session || phase === 'done') return;
    let alive = true;
    setSaveState('saving');
    const t = window.setTimeout(() => {
      api.me.autosaveWorkout(session.id, draft)
        .then(() => { if (alive) setSaveState('saved'); })
        .catch(() => { if (alive) setSaveState('local'); });
    }, 800);
    return () => { alive = false; window.clearTimeout(t); };
  }, [draft, phase, session]);

  const requestClose = useCallback(() => {
    if (phase === 'done') { onClose(); return; }
    if (loggedSetCount(draft) === 0) {
      // An empty session is not a workout. Discard it on the server too, or
      // it stays open for 24 hours and every later start resumes it instead
      // of starting the day the member actually tapped.
      if (!session) { clearDraft(); onClose(); return; }
      void api.me.discardWorkout(session.id)
        .catch(() => { /* already gone is fine */ })
        .then(() => { clearDraft(); onDiscarded?.(); onClose(); });
      return;
    }
    setConfirmClose(true);
  }, [draft, phase, onClose, onDiscarded, session]);

  const shellRef = useDialogA11y({ open: true, onClose: confirmClose ? undefined : requestClose, escapeCloses: !confirmClose });

  // The screen sits over the page; stop the page scrolling underneath it.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const ex = draft.exercises[draft.current];
  const isLast = draft.current === draft.exercises.length - 1;
  const logged = loggedSetCount(draft);

  const update = (fn: (d: WorkoutDraft) => WorkoutDraft) => setDraft((d) => fn(structuredClone(d)));

  const setField = (i: number, field: SetField, value: string) =>
    update((d) => { d.exercises[d.current].sets[i][field] = value.replace(/[^\d.,]/g, '').slice(0, 6); return d; });

  const step = (i: number, field: SetField, delta: number) => update((d) => {
    const s = d.exercises[d.current].sets[i];
    const next = Math.max(0, (num(s[field] ?? '') ?? 0) + delta);
    // Reps are whole; kg, minutes and km keep their half-steps.
    s[field] = field === 'reps' ? String(Math.round(next)) : fmtKg(next);
    return d;
  });

  const toggleDone = (i: number) => {
    const s = ex.sets[i];
    const becomingDone = !s.done;
    if (becomingDone && !hasWork(s)) return;
    const next = structuredClone(draft);
    next.exercises[next.current].sets[i].done = becomingDone;

    // A superset is one round of two movements: the partner's matching set
    // comes first and the rest belongs after the group, not after every set.
    const partner = becomingDone ? supersetPartner(next, next.current, i) : null;
    if (partner !== null) {
      next.current = partner;
    } else if (becomingDone) {
      // A finished exercise folds away and the next unfinished one opens.
      const target = nextExerciseIndex(next);
      if (target !== next.current) next.current = target;
    }

    const moved = next.current !== draft.current;
    setDraft(next);
    if (moved) document.getElementById('gw-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    if (!becomingDone) return;
    if (beatsBest(s, ex.best_kg)) {
      setFlash(`New best on ${ex.name}: ${fmtKg(num(s.weight))} kg`);
      buzz([60, 40, 60]);
    }
    if (partner !== null) {
      setFlash(`Superset: ${next.exercises[partner].name} next`);
      return;
    }
    const seconds = ex.rest_seconds && ex.rest_seconds > 0 ? ex.rest_seconds : DEFAULT_REST;
    const lastOfAll = isLast && ex.sets.every((x, j) => j === i || x.done);
    if (!lastOfAll) setRest({ endsAt: Date.now() + seconds * 1000, total: seconds });
  };

  const addSet = () => update((d) => {
    const sets = d.exercises[d.current].sets;
    const prev = sets[sets.length - 1];
    if (sets.length < 20) {
      sets.push({ weight: prev?.weight ?? '', reps: prev?.reps ?? '', time: prev?.time, distance: prev?.distance, done: false });
    }
    return d;
  });

  const removeSet = (i: number) => update((d) => {
    const sets = d.exercises[d.current].sets;
    if (sets.length > 1) sets.splice(i, 1);
    return d;
  });

  const setMeta = (i: number, patch: Partial<DraftSet>) => update((d) => {
    d.exercises[d.current].sets[i] = { ...d.exercises[d.current].sets[i], ...patch };
    return d;
  });

  /** Replace the movement, keeping the sets already typed. */
  const swapExercise = (index: number, name: string, exerciseId: string | null) => update((d) => {
    const x = d.exercises[index];
    if (!x) return d;
    d.exercises[index] = {
      ...x,
      name,
      exercise_id: exerciseId,
      // Everything below describes the movement that is no longer here.
      prescription: null,
      cues: null,
      media_url: null,
      video_url: null,
      best_kg: null,
      last_summary: null,
      last_date: null,
      // The snapshot position belongs to the movement that was prescribed.
      prescribed_index: null,
    };
    return d;
  });

  /** Add an unplanned movement after the prescription. */
  const addExercise = (name: string, exerciseId: string | null) => {
    const index = draft.exercises.length;
    update((d) => {
      d.exercises.push({
        name,
        exercise_id: exerciseId,
        kind: 'load_reps',
        prescription: null,
        rest_seconds: null,
        notes: null,
        media_url: null,
        video_url: null,
        best_kg: null,
        last_summary: null,
        last_date: null,
        sets: [{ weight: '', reps: '', done: false }],
      });
      d.current = index;
      return d;
    });
    document.getElementById('gw-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const go = (index: number) => {
    update((d) => { d.current = Math.max(0, Math.min(d.exercises.length - 1, index)); return d; });
    document.getElementById('gw-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finish = async () => {
    if (logged === 0) return;
    setRest(null);
    setError(null);
    setPhase('saving');
    try {
      if (!session) {
        // A draft kept before server sessions still uses the one-shot route.
        const res = await api.me.logWorkout(toLogInput(draft));
        clearDraft();
        setSummary(res.data);
        setPhase('done');
        buzz([80, 60, 120]);
        onSaved?.(res.data);
        return;
      }
      const res = await api.me.submitWorkout(session.id, toLogInput(draft));
      clearDraft();
      setSummary(res.data.summary);
      setPhase('done');
      buzz([80, 60, 120]);
      onSaved?.(res.data.summary);
    } catch (err) {
      setPhase('train');
      if (err instanceof ApiError && err.status === 409) {
        setError('This workout was already submitted.');
      } else if (err instanceof ApiError && err.status === 403) {
        setError('Your health screening needs your trainer\'s clearance before you log workouts. Your workout is saved on this phone.');
      } else if (err instanceof ApiError && err.status === 429) {
        setError(err.message);
      } else if (err instanceof ApiError && err.status === 400) {
        setError(err.message || 'Something in this workout could not be saved.');
      } else {
        setError('Could not reach the studio. Your workout is saved on this phone — try again when you\'re back online.');
      }
    }
  };

  const discard = async () => {
    if (session) {
      try { await api.me.discardWorkout(session.id); } catch { /* the local copy still goes */ }
    }
    clearDraft();
    setConfirmClose(false);
    onDiscarded?.();
    onClose();
  };

  const elapsedFrom = useMemo(() => new Date(draft.started_at).getTime(), [draft.started_at]);

  return (
    <div data-no-pull-refresh className="fixed inset-0 z-[80] flex flex-col" style={{ background: 'var(--bg-canvas)' }}>
      <div ref={shellRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex min-h-0 flex-1 flex-col">
        {phase === 'done' && summary ? (
          <Summary summary={summary} draft={draft} titleId={titleId} onDone={onClose} />
        ) : (
          <>
            <Header draft={draft} titleId={titleId} startedAt={elapsedFrom} onClose={requestClose} saveState={saveState} />

            <div id="gw-scroll" className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
              <div className="mx-auto max-w-[560px]">
                <ExerciseTabs draft={draft} onPick={go} />
                <AnimatePresence mode="wait">
                  <m.div key={draft.current}
                    initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.28, ease: EASE }}>
                    <ExerciseCard ex={ex} onSwap={() => setPicker({ mode: 'swap', index: draft.current })} />
                    <SetTable ex={ex} onField={setField} onStep={step} onToggle={toggleDone} onRemove={removeSet} onMeta={setMeta} />
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" onClick={addSet}
                        className="flex h-[44px] items-center justify-center gap-1.5 rounded-[12px] text-[13px] font-[700]"
                        style={{ border: '1px dashed var(--border)', color: MC.muted }}>
                        <Plus size={15} aria-hidden /> Add a set
                      </button>
                      <button type="button" onClick={() => setPicker({ mode: 'add', index: draft.current })}
                        className="flex h-[44px] items-center justify-center gap-1.5 rounded-[12px] text-[13px] font-[700]"
                        style={{ border: '1px dashed var(--border)', color: MC.muted }}>
                        <Plus size={15} aria-hidden /> Add exercise
                      </button>
                    </div>
                  </m.div>
                </AnimatePresence>

                {error && (
                  <p role="alert" className="mt-4 rounded-[12px] px-4 py-3 text-[12.5px] font-[650] leading-relaxed"
                    style={{ background: rgba(MC.danger, 0.1), color: MC.dangerText }}>
                    {error}
                  </p>
                )}
              </div>
            </div>

            <Footer
              canBack={draft.current > 0}
              isLast={isLast}
              saving={phase === 'saving'}
              logged={logged}
              onBack={() => go(draft.current - 1)}
              onNext={() => go(draft.current + 1)}
              onSubmit={() => void finish()}
              onPause={requestClose}
            />
          </>
        )}
      </div>

      <AnimatePresence>
        {rest && phase === 'train' && (
          <RestTimer key="rest" rest={rest}
            onChange={(delta) => setRest((r) => (r ? { endsAt: Math.max(Date.now(), r.endsAt + delta * 1000), total: Math.max(15, r.total + delta) } : r))}
            onDone={() => setRest(null)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {flash && <PrFlash key={flash} text={flash} onGone={() => setFlash(null)} />}
      </AnimatePresence>

      {picker && (
        <ExercisePickerSheet
          mode={picker.mode}
          alternatives={picker.mode === 'swap' ? ex.alternatives ?? null : null}
          onPick={(name, exerciseId) => {
            if (picker.mode === 'swap') swapExercise(picker.index, name, exerciseId);
            else addExercise(name, exerciseId);
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}

      {confirmClose && (
        <CloseSheet
          onKeep={() => { setConfirmClose(false); onClose(); }}
          onDiscard={() => void discard()}
          onCancel={() => setConfirmClose(false)}
        />
      )}
    </div>
  );
}

function buzz(pattern: number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* no vibration motor, or not allowed — the screen still shows it */ }
}

/**
 * Hold the screen awake while `active`.
 *
 * A phone locks seconds after the last tap, and a locked screen suspends the
 * rest timer's buzz — the one moment it is needed. The browser drops the lock
 * whenever the page is hidden, so it is taken again on return. Silence is the
 * fallback: an old browser, a denied request or a low battery simply behaves
 * as before.
 */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let dead = false;
    let sentinel: WakeLockSentinel | null = null;

    const acquire = () => {
      if (dead || document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen')
        .then((s) => {
          if (dead) { void s.release().catch(() => {}); return; }
          sentinel = s;
        })
        .catch(() => { /* not allowed, or the battery is low */ });
    };

    acquire();
    const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release().catch(() => {});
    };
  }, [active]);
}

// ── Header ───────────────────────────────────────────────────────────────────

function Header({ draft, titleId, startedAt, onClose, saveState }: {
  draft: WorkoutDraft; titleId: string; startedAt: number; onClose: () => void; saveState: SaveState;
}) {
  const done = exercisesDone(draft);
  const pct = Math.round((done / draft.exercises.length) * 100);
  const saved = saveState === 'saving' ? 'Saving…'
    : saveState === 'saved' ? 'Saved'
      : saveState === 'local' ? 'Saved on this phone' : '';
  return (
    <header className="shrink-0 px-4 pt-[max(12px,env(safe-area-inset-top))]"
      style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-card)' }}>
      <div className="mx-auto flex max-w-[560px] items-center gap-3 pb-3">
        <button type="button" onClick={onClose} aria-label="Close workout"
          className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-full"
          style={{ background: 'var(--bg-subtle)', color: MC.ink }}>
          <X size={18} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate text-[15px] font-[800]" style={{ color: MC.ink }}>{draft.title}</h2>
          <p className="text-[12px] font-[650] tabular-nums" style={{ color: MC.muted }}>
            <Elapsed since={startedAt} /> · {done}/{draft.exercises.length} exercises{saved ? ` · ${saved}` : ''}
          </p>
        </div>
      </div>
      <div className="mx-auto h-1 max-w-[560px] overflow-hidden rounded-full" style={{ background: 'var(--bg-subtle)' }}
        role="progressbar" aria-label="Exercises done" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <m.div className="h-full rounded-full" style={{ background: MC.primary }}
          initial={false} animate={{ width: `${pct}%` }} transition={{ duration: 0.5, ease: EASE }} />
      </div>
    </header>
  );
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return <span aria-label="Time training">{h ? `${h}:` : ''}{mm}:{ss}</span>;
}

// ── Exercise navigation and card ────────────────────────────────────────────

function ExerciseTabs({ draft, onPick }: { draft: WorkoutDraft; onPick: (i: number) => void }) {
  const active = useRef<HTMLButtonElement | null>(null);
  const currentIndex = draft.current;
  useEffect(() => { active.current?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }, [currentIndex]);
  if (draft.exercises.length < 2) return null;
  return (
    <nav aria-label="Exercises" className="-mx-4 mb-3 overflow-x-auto px-4 [scrollbar-width:none]">
      <ol className="flex gap-1.5">
        {draft.exercises.map((x, i) => {
          const current = i === draft.current;
          const done = x.sets.some(isLogged);
          return (
            <li key={`${x.name}-${i}`}>
              <button type="button" ref={current ? active : undefined} onClick={() => onPick(i)}
                aria-current={current ? 'step' : undefined}
                className="flex h-8 items-center gap-1 whitespace-nowrap rounded-full px-3 text-[12px] font-[700] transition-colors"
                style={current
                  ? { background: MC.primary, color: '#fff' }
                  : done
                    ? { background: rgba(GOOD, 0.12), color: GOOD }
                    : { background: 'var(--bg-subtle)', color: MC.muted }}>
                {done && !current && <Check size={12} aria-label="done" />}
                {i + 1}. {x.name.length > 18 ? `${x.name.slice(0, 17)}…` : x.name}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ExerciseCard({ ex, onSwap }: { ex: DraftExercise; onSwap: () => void }) {
  return (
    <section className="mb-3 overflow-hidden rounded-[18px]" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      {ex.media_url && (
        <div className="flex max-h-[220px] items-center justify-center overflow-hidden" style={{ background: 'var(--bg-subtle)' }}>
          <ExerciseMedia src={ex.media_url} alt={`How to do ${ex.name}`} className="max-h-[220px] w-auto object-contain" />
        </div>
      )}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-[20px] font-[820] leading-tight tracking-[-0.02em]" style={{ color: MC.ink }}>{ex.name}</h3>
          <button type="button" onClick={onSwap}
            className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-[750]"
            style={{ background: 'var(--bg-subtle)', color: MC.muted, minHeight: 32 }}>
            <Repeat size={12} aria-hidden /> Swap
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ex.prescription && (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-[700]"
              style={{ background: rgba(MC.primary, 0.12), color: MC.primary }}>
              <Dumbbell size={12} aria-hidden /> {ex.prescription}
            </span>
          )}
          {ex.rest_seconds ? (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-[700]"
              style={{ background: 'var(--bg-subtle)', color: MC.muted }}>
              <Timer size={12} aria-hidden /> Rest {ex.rest_seconds}s
            </span>
          ) : null}
          {ex.tempo ? (
            <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-[700]"
              style={{ background: 'var(--bg-subtle)', color: MC.muted }}>
              Tempo {ex.tempo}
            </span>
          ) : null}
          {ex.superset_group ? (
            <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-[700]"
              style={{ background: rgba(MC.primary, 0.12), color: MC.primary }}>
              Superset {ex.superset_group}
            </span>
          ) : null}
          {ex.warmup_sets ? (
            <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-[700]"
              style={{ background: 'var(--bg-subtle)', color: MC.muted }}>
              {ex.warmup_sets} warm-up {ex.warmup_sets === 1 ? 'set' : 'sets'} first
            </span>
          ) : null}
          {ex.best_kg !== null && (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-[700]"
              style={{ background: rgba(GOOD, 0.1), color: GOOD }}>
              <Trophy size={12} aria-hidden /> Best {fmtKg(ex.best_kg)} kg
            </span>
          )}
        </div>
        {ex.last_summary && (
          <p className="mt-3 flex items-start gap-1.5 text-[12.5px] leading-relaxed" style={{ color: MC.muted }}>
            <History size={13} className="mt-[3px] shrink-0" aria-hidden />
            <span><span className="font-[700]" style={{ color: MC.ink }}>Last time</span>{ex.last_date ? ` (${shortDate(ex.last_date)})` : ''}: {ex.last_summary}</span>
          </p>
        )}
        {ex.notes && <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: MC.muted }}>{ex.notes}</p>}
        {ex.cues && ex.cues.length > 0 && (
          <ul className="mt-2 space-y-0.5">
            {ex.cues.map((cue, i) => (
              <li key={i} className="text-[12.5px] leading-relaxed" style={{ color: MC.muted }}>• {cue}</li>
            ))}
          </ul>
        )}
        {ex.alternatives && ex.alternatives.length > 0 && (
          <p className="mt-2 text-[12px] leading-relaxed" style={{ color: MC.muted }}>
            <span className="font-[700]" style={{ color: MC.ink }}>If this hurts:</span>{' '}
            {ex.alternatives.map((a) => (typeof a === 'string' ? a : a.name)).join(', ')}
          </p>
        )}
        {ex.video_url && (
          <a href={ex.video_url} target="_blank" rel="noopener noreferrer"
            className="mt-2 inline-block text-[12.5px] font-[750]" style={{ color: MC.primaryText }}>
            Watch how →
          </a>
        )}
      </div>
    </section>
  );
}

function shortDate(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// ── Sets ─────────────────────────────────────────────────────────────────────

function SetTable({ ex, onField, onStep, onToggle, onRemove, onMeta }: {
  ex: DraftExercise;
  onField: (i: number, field: SetField, value: string) => void;
  onStep: (i: number, field: SetField, delta: number) => void;
  onToggle: (i: number) => void;
  onRemove: (i: number) => void;
  onMeta: (i: number, patch: Partial<DraftSet>) => void;
}) {
  // kg × reps for a lift, +kg × seconds for a plank, kg × metres for a carry,
  // minutes × km for a run — the same two-column row either way.
  const columns = setColumns(ex.kind);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[28px_1fr_1fr_48px] items-center gap-2 px-1 text-[12px] font-[780] uppercase tracking-[0.12em]" style={{ color: MC.muted }}>
        <span>Set</span>
        {columns.map((c) => <span key={c.field} className="text-center">{c.label}</span>)}
        <span className="sr-only">Done</span>
      </div>
      {ex.sets.map((s, i) => (
        <SetRow key={i} n={i + 1} s={s} best={ex.best_kg} canRemove={ex.sets.length > 1} columns={columns}
          onField={(f, v) => onField(i, f, v)} onStep={(f, d) => onStep(i, f, d)}
          onToggle={() => onToggle(i)} onRemove={() => onRemove(i)} onMeta={(p) => onMeta(i, p)} />
      ))}
    </div>
  );
}

function SetRow({ n, s, best, canRemove, columns, onField, onStep, onToggle, onRemove, onMeta }: {
  n: number; s: DraftSet; best: number | null; canRemove: boolean;
  columns: [SetColumn, SetColumn];
  onField: (f: SetField, v: string) => void;
  onStep: (f: SetField, d: number) => void;
  onToggle: () => void;
  onRemove: () => void;
  onMeta: (patch: Partial<DraftSet>) => void;
}) {
  const [details, setDetails] = useState(false);
  const ready = hasWork(s);
  const pr = s.done && beatsBest(s, best);
  const effort = [s.rpe ? `RPE ${s.rpe}` : null, s.rir ? `RIR ${s.rir}` : null, s.notes ? 'note' : null]
    .filter(Boolean).join(' · ');
  return (
    <m.div layout className="rounded-[14px] p-1.5"
      style={{
        background: s.done ? rgba(GOOD, 0.08) : 'var(--bg-card)',
        border: `1px solid ${s.done ? rgba(GOOD, 0.35) : 'var(--border)'}`,
      }}>
      <div className="grid grid-cols-[44px_1fr_1fr_48px] items-center gap-2">
        <button type="button" onClick={canRemove && !s.done ? onRemove : undefined} disabled={!canRemove || s.done}
          aria-label={canRemove && !s.done ? `Remove set ${n}` : `Set ${n}`}
          className="grid h-[44px] w-[44px] place-items-center text-[13px] font-[800] tabular-nums" style={{ color: pr ? GOOD : MC.muted }}>
          {pr ? <Trophy size={14} aria-label="New best" />
            : s.set_type === 'warmup' ? <span aria-label={`Set ${n}, warm-up`}>W</span> : n}
        </button>
        {columns.map((c) => (
          <Stepper key={c.field} label={`Set ${n} ${c.spoken}`} value={s[c.field] ?? ''} inputMode={c.inputMode} disabled={s.done}
            onChange={(v) => onField(c.field, v)} onMinus={() => onStep(c.field, -c.step)} onPlus={() => onStep(c.field, c.step)} />
        ))}
        <m.button type="button" onClick={onToggle} disabled={!ready && !s.done} whileTap={{ scale: 0.9 }}
          aria-pressed={s.done} aria-label={s.done ? `Set ${n} done — tap to undo` : `Mark set ${n} done`}
          className="grid h-[44px] w-[44px] place-items-center rounded-[12px] transition-colors disabled:opacity-40"
          style={s.done ? { background: GOOD, color: '#fff' } : { background: 'var(--bg-subtle)', color: MC.muted }}>
          <Check size={20} strokeWidth={3} aria-hidden />
        </m.button>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <button type="button" onClick={() => setDetails((v) => !v)} aria-expanded={details}
            aria-label={`Set ${n} effort and notes`}
            className="relative shrink-0 text-[12px] font-[700] after:absolute after:-inset-x-1 after:-inset-y-[14px] after:content-['']" style={{ color: MC.muted }}>
            {details ? 'Hide effort' : 'Effort & notes'}
          </button>
          {SET_TYPES.map((t) => {
            const on = s.set_type === t.value;
            return (
              <button key={t.value} type="button"
                onClick={() => onMeta({ set_type: on ? 'working' : t.value })}
                aria-pressed={on}
                aria-label={`Set ${n} ${t.label}`}
                className="relative shrink-0 text-[12px] font-[750] after:absolute after:-inset-x-1 after:-inset-y-[14px] after:content-['']"
                style={{ color: on ? GOOD : MC.muted }}>
                {t.label}{on ? ' ✓' : ''}
              </button>
            );
          })}
        </div>
        {!details && effort && (
          <span className="truncate text-[12px] font-[650] tabular-nums" style={{ color: MC.muted }}>{effort}</span>
        )}
      </div>

      {details && (
        <div className="mt-1 grid grid-cols-2 gap-2 px-1 pb-1">
          <label className="text-[12px] font-[700]" style={{ color: MC.muted }}>
            RPE (0–10)
            <input value={s.rpe ?? ''} inputMode="numeric" maxLength={2} aria-label={`Set ${n} RPE`}
              onChange={(e) => onMeta({ rpe: e.target.value.replace(/[^\d]/g, '').slice(0, 2) })}
              className="mt-1 h-9 w-full rounded-[10px] px-2 text-center text-[13px] font-[750] tabular-nums outline-none"
              style={{ background: 'var(--bg-subtle)', color: MC.ink }} />
          </label>
          <label className="text-[12px] font-[700]" style={{ color: MC.muted }}>
            RIR (0–5)
            <input value={s.rir ?? ''} inputMode="numeric" maxLength={1} aria-label={`Set ${n} RIR`}
              onChange={(e) => onMeta({ rir: e.target.value.replace(/[^\d]/g, '').slice(0, 1) })}
              className="mt-1 h-9 w-full rounded-[10px] px-2 text-center text-[13px] font-[750] tabular-nums outline-none"
              style={{ background: 'var(--bg-subtle)', color: MC.ink }} />
          </label>
          <label className="col-span-2 text-[12px] font-[700]" style={{ color: MC.muted }}>
            Note
            <input value={s.notes ?? ''} maxLength={200} aria-label={`Set ${n} note`}
              onChange={(e) => onMeta({ notes: e.target.value })}
              className="mt-1 h-9 w-full rounded-[10px] px-2 text-[12.5px] font-[600] outline-none"
              style={{ background: 'var(--bg-subtle)', color: MC.ink }} />
          </label>
        </div>
      )}
    </m.div>
  );
}

function Stepper({ label, value, inputMode, disabled, onChange, onMinus, onPlus }: {
  label: string; value: string; inputMode: 'decimal' | 'numeric'; disabled: boolean;
  onChange: (v: string) => void; onMinus: () => void; onPlus: () => void;
}) {
  return (
    <div className="flex h-[44px] items-center overflow-hidden rounded-[12px]" style={{ background: 'var(--bg-subtle)' }}>
      <button type="button" onClick={onMinus} disabled={disabled} aria-label={`${label}: less`}
        className="relative grid h-full w-8 shrink-0 place-items-center after:absolute after:-inset-x-[8px] after:inset-y-0 after:content-[''] disabled:opacity-30" style={{ color: MC.muted }}>
        <Minus size={14} aria-hidden />
      </button>
      <input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
        inputMode={inputMode} enterKeyHint="done" aria-label={label}
        className="h-full w-full min-w-0 bg-transparent text-center text-[16px] font-[800] tabular-nums outline-none disabled:opacity-100"
        style={{ color: MC.ink }} />
      <button type="button" onClick={onPlus} disabled={disabled} aria-label={`${label}: more`}
        className="relative grid h-full w-8 shrink-0 place-items-center after:absolute after:-inset-x-[8px] after:inset-y-0 after:content-[''] disabled:opacity-30" style={{ color: MC.muted }}>
        <Plus size={14} aria-hidden />
      </button>
    </div>
  );
}

// ── Footer ───────────────────────────────────────────────────────────────────

function Footer({ canBack, isLast, saving, logged, onBack, onNext, onSubmit, onPause }: {
  canBack: boolean; isLast: boolean; saving: boolean; logged: number;
  onBack: () => void; onNext: () => void; onSubmit: () => void; onPause: () => void;
}) {
  return (
    <footer className="shrink-0 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3"
      style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-card)' }}>
      <div className="mx-auto max-w-[560px]">
        {/* The workout can end anywhere. Submitting only from the last tab
            meant a member who was done after three of five exercises had to
            page through the rest to find the button. */}
        {!isLast && logged > 0 && (
          <button type="button" onClick={onSubmit} disabled={saving}
            className="mb-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-[750] disabled:opacity-50"
            style={{ color: GOOD }}>
            {saving ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Flag size={14} aria-hidden />}
            Finish workout now
          </button>
        )}
      </div>
      <div className="mx-auto flex max-w-[560px] gap-2">
        <button type="button" onClick={onBack} disabled={!canBack} aria-label="Previous exercise"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-[13px] disabled:opacity-30"
          style={{ background: 'var(--bg-subtle)', color: MC.ink }}>
          <ChevronLeft size={20} aria-hidden />
        </button>
        {isLast ? (
          <button type="button" onClick={onSubmit} disabled={saving || logged === 0}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[13px] text-[14px] font-[780] text-white disabled:opacity-50"
            style={{ background: GOOD }}>
            {saving ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Submitting…</> : <><Flag size={16} aria-hidden /> Submit workout</>}
          </button>
        ) : (
          <button type="button" onClick={onNext}
            className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[13px] text-[14px] font-[780] text-white"
            style={{ background: MC.primary }}>
            Next exercise <ChevronRight size={18} aria-hidden />
          </button>
        )}
        <button type="button" onClick={onPause} aria-label="Pause workout"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-[13px]"
          style={{ background: 'var(--bg-subtle)', color: MC.ink }}>
          <Pause size={18} aria-hidden />
        </button>
      </div>
    </footer>
  );
}

// ── Rest timer ───────────────────────────────────────────────────────────────

function RestTimer({ rest, onChange, onDone }: {
  rest: { endsAt: number; total: number };
  onChange: (deltaSeconds: number) => void;
  onDone: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (left > 0) { fired.current = false; return; }
    if (fired.current) return;
    fired.current = true;
    buzz([200, 100, 200]);
    const t = window.setTimeout(onDone, 1200);
    return () => window.clearTimeout(t);
  }, [left, onDone]);

  const r = 34;
  const c = 2 * Math.PI * r;
  const frac = rest.total > 0 ? left / rest.total : 0;

  return (
    <m.div role="status" aria-live="polite"
      initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="pointer-events-auto fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[81] mx-auto flex max-w-[536px] items-center gap-4 rounded-[20px] p-3 pr-4 shadow-2xl"
      style={{ background: palette.gray[900], color: '#fff' }}>
      <div className="relative grid h-[80px] w-[80px] shrink-0 place-items-center">
        <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r={r} fill="none" stroke="rgb(var(--rgb-white) / 0.14)" strokeWidth="6" />
          <circle cx="40" cy="40" r={r} fill="none" stroke={left === 0 ? GOOD : palette.blue[400]} strokeWidth="6"
            strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
            style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
        </svg>
        <span className="text-[20px] font-[820] tabular-nums">
          {left === 0 ? 'Go' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-[780]">{left === 0 ? 'Next set' : 'Rest'}</p>
        <div className="mt-2 flex gap-1.5">
          <button type="button" onClick={() => onChange(-15)} className="h-[44px] rounded-full px-4 text-[12px] font-[750]"
            style={{ background: 'rgb(var(--rgb-white) / 0.12)' }}>−15s</button>
          <button type="button" onClick={() => onChange(15)} className="h-[44px] rounded-full px-4 text-[12px] font-[750]"
            style={{ background: 'rgb(var(--rgb-white) / 0.12)' }}>+15s</button>
          <button type="button" onClick={onDone} className="h-[44px] rounded-full px-4 text-[12px] font-[750]"
            style={{ background: '#fff', color: palette.gray[900] }}>Skip</button>
        </div>
      </div>
    </m.div>
  );
}

// ── Moments ──────────────────────────────────────────────────────────────────

function PrFlash({ text, onGone }: { text: string; onGone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onGone, 2600);
    return () => window.clearTimeout(t);
  }, [onGone]);
  return (
    <m.div role="status" aria-live="assertive"
      initial={{ y: -40, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -30, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      className="fixed inset-x-4 top-[max(16px,env(safe-area-inset-top))] z-[82] mx-auto flex max-w-[420px] items-center gap-3 rounded-[16px] px-4 py-3 text-white shadow-2xl"
      style={{ background: GOOD }}>
      <Trophy size={20} aria-hidden />
      <span className="text-[13.5px] font-[780]">{text}</span>
    </m.div>
  );
}

/**
 * Swap the current movement, or add one that was not prescribed.
 *
 * Two sources: the trainer's named alternatives (which carry a library id) and
 * the studio library itself. A free-text name is allowed because a member may
 * know exactly what they did and the library may not hold it; the server stores
 * that as a name with no id, which is what the trainer's log does too.
 */
function ExercisePickerSheet({ mode, alternatives, onPick, onClose }: {
  mode: 'swap' | 'add';
  alternatives: DraftExercise['alternatives'] | null;
  onPick: (name: string, exerciseId: string | null) => void;
  onClose: () => void;
}) {
  const ref = useDialogA11y({ open: true, onClose });
  const id = useId();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<LibraryExercise[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); setLoading(false); return; }
    let live = true;
    setLoading(true);
    const t = window.setTimeout(() => {
      api.exercises.list({ q: term, limit: 12 })
        .then((r) => { if (live) setResults(r.exercises ?? []); })
        .catch(() => { if (live) setResults([]); })
        .finally(() => { if (live) setLoading(false); });
    }, 250);
    return () => { live = false; window.clearTimeout(t); };
  }, [q]);

  const named = (alternatives ?? []).map((a) => (
    typeof a === 'string' ? { name: a, id: null as string | null } : { name: a.name, id: a.exercise_id ?? null }
  ));
  const term = q.trim();
  const exact = [...named, ...results.map((r) => ({ name: r.name, id: r.id }))]
    .some((r) => r.name.trim().toLowerCase() === term.toLowerCase());

  return (
    <div data-no-pull-refresh className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0" style={{ background: 'rgb(var(--rgb-black) / 0.5)' }} onClick={onClose} aria-hidden />
      <m.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id}
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3, ease: EASE }}
        className="relative m-3 flex max-h-[80vh] w-full max-w-[460px] flex-col rounded-[20px] p-5 pb-[max(20px,env(safe-area-inset-bottom))]"
        style={{ background: 'var(--bg-card)' }}>
        <h3 id={id} className="text-[16px] font-[800]" style={{ color: MC.ink }}>
          {mode === 'swap' ? 'Swap this exercise' : 'Add an exercise'}
        </h3>
        <p className="mt-1 text-[12.5px] leading-relaxed" style={{ color: MC.muted }}>
          {mode === 'swap'
            ? 'The sets you have already typed stay. The prescription is cleared.'
            : 'It is added after your planned exercises and saved with the workout.'}
        </p>

        <label className="mt-3 flex h-[44px] items-center gap-2 rounded-[12px] px-3"
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
          <Search size={15} aria-hidden style={{ color: MC.muted }} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search the exercise library"
            className="h-full w-full min-w-0 bg-transparent text-[13.5px] font-[650] outline-none"
            style={{ color: MC.ink }}
          />
        </label>

        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {named.length > 0 && (
            <>
              <p className="mt-2 text-[12px] font-[780] uppercase tracking-[0.1em]" style={{ color: MC.muted }}>
                From your trainer
              </p>
              {named.map((a) => (
                <button key={`alt-${a.name}`} type="button" onClick={() => onPick(a.name, a.id)}
                  className="mt-1 flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[10px] px-2 text-left text-[13px] font-[700]"
                  style={{ color: MC.ink }}>
                  <span className="truncate">{a.name}</span>
                  <ChevronRight size={14} aria-hidden style={{ color: MC.muted }} />
                </button>
              ))}
            </>
          )}

          {loading && (
            <p className="mt-3 flex items-center gap-2 text-[12.5px]" style={{ color: MC.muted }}>
              <Loader2 size={13} className="animate-spin" aria-hidden /> Searching…
            </p>
          )}

          {results.length > 0 && (
            <p className="mt-2 text-[12px] font-[780] uppercase tracking-[0.1em]" style={{ color: MC.muted }}>
              Library
            </p>
          )}
          {results.map((r) => (
            <button key={r.id} type="button" onClick={() => onPick(r.name, r.id)}
              className="mt-1 flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[10px] px-2 text-left text-[13px] font-[700]"
              style={{ color: MC.ink }}>
              <span className="truncate">{r.name}</span>
              {r.equipment_name && (
                <span className="shrink-0 text-[12px] font-[650]" style={{ color: MC.muted }}>{r.equipment_name}</span>
              )}
            </button>
          ))}

          {term.length >= 2 && !exact && (
            <button type="button" onClick={() => onPick(term, null)}
              className="mt-2 flex min-h-[44px] w-full items-center gap-2 rounded-[10px] px-2 text-left text-[13px] font-[750]"
              style={{ color: MC.primaryText, border: '1px dashed var(--border)' }}>
              <Plus size={14} aria-hidden /> Use “{term}”
            </button>
          )}

          {term.length < 2 && named.length === 0 && (
            <p className="mt-4 text-[12.5px]" style={{ color: MC.muted }}>
              Type at least two letters to search, or name the exercise yourself.
            </p>
          )}
        </div>

        <button type="button" onClick={onClose}
          className="mt-3 h-[44px] w-full shrink-0 rounded-[13px] text-[13.5px] font-[700]" style={{ color: MC.muted }}>
          Cancel
        </button>
      </m.div>
    </div>
  );
}

function CloseSheet({ onKeep, onDiscard, onCancel }: { onKeep: () => void; onDiscard: () => void; onCancel: () => void }) {
  const ref = useDialogA11y({ open: true, onClose: onCancel });
  const id = useId();
  return (
    <div data-no-pull-refresh className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0" style={{ background: 'rgb(var(--rgb-black) / 0.5)' }} onClick={onCancel} aria-hidden />
      <m.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id}
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3, ease: EASE }}
        className="relative m-3 w-full max-w-[420px] rounded-[20px] p-5 pb-[max(20px,env(safe-area-inset-bottom))]"
        style={{ background: 'var(--bg-card)' }}>
        <h3 id={id} className="text-[16px] font-[800]" style={{ color: MC.ink }}>Leave this workout?</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed" style={{ color: MC.muted }}>
          Keep it and carry on later from the Workout tab, or discard what you have logged.
        </p>
        <div className="mt-4 space-y-2">
          <button type="button" onClick={onKeep}
            className="h-12 w-full rounded-[13px] text-[14px] font-[750] text-white" style={{ background: MC.primary }}>
            Keep for later
          </button>
          <button type="button" onClick={onDiscard}
            className="h-12 w-full rounded-[13px] text-[14px] font-[750]" style={{ background: rgba(MC.danger, 0.1), color: MC.dangerText }}>
            Discard workout
          </button>
          <button type="button" onClick={onCancel}
            className="h-[44px] w-full rounded-[13px] text-[13.5px] font-[700]" style={{ color: MC.muted }}>
            Keep training
          </button>
        </div>
      </m.div>
    </div>
  );
}

// ── Finish ───────────────────────────────────────────────────────────────────

function Summary({ summary, draft, titleId, onDone }: {
  summary: MeWorkoutSummary; draft: WorkoutDraft; titleId: string; onDone: () => void;
}) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(draft.started_at).getTime()) / 60_000));
  const volume = summary.volume_kg || volumeOf(draft);
  const stats = [
    { label: minutes === 1 ? 'Minute' : 'Minutes', value: String(minutes) },
    { label: 'Sets', value: String(summary.sets) },
    { label: 'Volume', value: volume >= 1000 ? `${(volume / 1000).toFixed(1)} t` : `${volume} kg` },
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(40px,env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col">
        <div className="relative mx-auto mb-5 grid h-24 w-24 place-items-center">
          <Burst />
          <m.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}
            className="grid h-24 w-24 place-items-center rounded-full text-white" style={{ background: GOOD }}>
            <Check size={44} strokeWidth={3} aria-hidden />
          </m.span>
        </div>
        <m.h2 id={titleId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, ease: EASE }}
          className="text-center text-[28px] font-[850] tracking-[-0.03em]" style={{ color: MC.ink }}>
          Workout done
        </m.h2>
        <p className="mt-1 text-center text-[13px]" style={{ color: MC.muted }}>
          Saved, and your trainer can see it.
        </p>

        <div className="mt-6 grid grid-cols-3 gap-2">
          {stats.map((s, i) => (
            <m.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.07, ease: EASE }}
              className="rounded-[16px] p-3 text-center" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <p className="text-[22px] font-[850] tabular-nums tracking-[-0.02em]" style={{ color: MC.ink }}>{s.value}</p>
              <p className="text-[12px] font-[750] uppercase tracking-[0.12em]" style={{ color: MC.muted }}>{s.label}</p>
            </m.div>
          ))}
        </div>

        {summary.prs.length > 0 && (
          <m.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, ease: EASE }}
            className="mt-5 rounded-[18px] p-4" style={{ background: rgba(GOOD, 0.08), border: `1px solid ${rgba(GOOD, 0.3)}` }}>
            <h3 className="mb-2 flex items-center gap-2 text-[13.5px] font-[800]" style={{ color: GOOD }}>
              <Trophy size={16} aria-hidden /> {summary.prs.length === 1 ? 'Personal best' : `${summary.prs.length} personal bests`}
            </h3>
            <ul className="space-y-1.5">
              {summary.prs.slice(0, 6).map((p, i) => (
                <li key={i} className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="truncate font-[700]" style={{ color: MC.ink }}>{p.exercise}</span>
                  <span className="shrink-0 font-[750] tabular-nums" style={{ color: MC.ink }}>
                    {p.weight_kg !== null ? `${fmtKg(p.weight_kg)} kg` : ''}{p.reps !== null ? ` × ${p.reps}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </m.section>
        )}

        <div className="flex-1" />
        <button type="button" onClick={onDone}
          className="mt-6 h-12 w-full rounded-[13px] text-[14px] font-[780] text-white" style={{ background: MC.primary }}>
          Done
        </button>
      </div>
    </div>
  );
}

/** A ring of dots flying outward — the finish moment, drawn with transforms only. */
function Burst() {
  const dots = Array.from({ length: 14 }, (_, i) => i);
  const colors = [palette.emerald[400], palette.blue[400], palette.emerald[500], palette.blue[500]];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {dots.map((i) => {
        const a = (i / dots.length) * Math.PI * 2;
        return (
          <m.span key={i} className="absolute left-1/2 top-1/2 h-2 w-2 rounded-full"
            style={{ background: colors[i % colors.length], marginLeft: -4, marginTop: -4 }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{ x: Math.cos(a) * 78, y: Math.sin(a) * 78, opacity: [0, 1, 0], scale: [0.4, 1, 0.6] }}
            transition={{ duration: 0.9, delay: 0.15, ease: 'easeOut' }} />
        );
      })}
    </div>
  );
}
