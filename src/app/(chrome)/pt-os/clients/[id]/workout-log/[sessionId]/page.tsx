'use client';

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { m, AnimatePresence } from 'framer-motion';
import {
  Plus, Trash2, Copy, Check, Loader2, AlertCircle,
  Dumbbell, ChevronDown, ChevronLeft, Award, Clock, X, Minus, Pencil, Layers,
} from 'lucide-react';
import Guard from '@/components/Guard';
import ReviewPanel from '@/components/pt-os/workout-log/ReviewPanel';
import { Button } from '@/components/ui';
import FloatInput from '@/components/ui/FloatInput';
import ExercisePicker from '@/components/pt-os/workout-log/ExercisePicker';
import SessionSummary from '@/components/pt-os/workout-log/SessionSummary';
import SessionClock from '@/components/pt-os/workout-log/SessionClock';
import { api } from '@/lib/api';
import type { WorkoutSessionDetail, WorkoutSessionExercise, WorkoutSet, WorkoutPreviousExercise, WorkoutDistanceUnit, WorkoutSpeedUnit, WorkoutPlannedExercise, WorkoutSessionProgramme } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { dbDay, fmtDate } from '@/lib/format';
import { errorMessage } from '@/lib/forms/errors';
import { inlineNumber, stepFrom } from '@/lib/forms/inline';
import {
  describePrescription, effectiveKind, formatDuration, kindFields, timedTargets, trackingKind, type TrackingKind,
} from '@/lib/training-tracking';

const EASE = [0.16, 1, 0.3, 1] as const;

// Cardio actuals carried on every set write — mirrors workout_sets columns
// (migration 179) and the Training OS cardio_performances vocabulary.
const CARDIO_PASSTHROUGH_KEYS = [
  'duration_seconds', 'distance', 'distance_unit', 'average_speed', 'speed_unit',
  'calories_burned', 'average_heart_rate', 'cadence', 'steps_completed',
  'floors_completed', 'rounds_completed',
] as const;

type CardioFieldKey = (typeof CARDIO_PASSTHROUGH_KEYS)[number];

// Which actuals a cardio set shows, and which prescription modes publish them.
// Duration is entered in MINUTES and stored as seconds.
const CARDIO_FIELDS: Array<{
  key: CardioFieldKey; label: string; modes: string[]; minutes?: boolean; unit?: 'distance' | 'speed';
}> = [
  { key: 'duration_seconds', label: 'Duration (min)', modes: ['TIME', 'TIME_SPEED', 'TIME_DISTANCE', 'TIME_LOAD', 'PACE'], minutes: true },
  { key: 'distance', label: 'Distance', modes: ['DISTANCE', 'TIME_DISTANCE', 'DISTANCE_LOAD'], unit: 'distance' },
  { key: 'average_speed', label: 'Speed', modes: ['SPEED', 'TIME_SPEED'], unit: 'speed' },
  { key: 'calories_burned', label: 'Calories', modes: ['CALORIES'] },
  { key: 'average_heart_rate', label: 'Avg HR', modes: ['HEART_RATE'] },
  { key: 'cadence', label: 'Cadence (rpm)', modes: ['RPM'] },
  { key: 'steps_completed', label: 'Steps', modes: ['STEPS'] },
  { key: 'floors_completed', label: 'Floors', modes: ['FLOORS'] },
  { key: 'rounds_completed', label: 'Rounds', modes: ['ROUNDS'] },
];

// A hold is timed in SECONDS — "0.75 min" is not how anyone writes a plank.
const HOLD_FIELD: (typeof CARDIO_FIELDS)[number] = { key: 'duration_seconds', label: 'Hold (s)', modes: ['HOLD'] };

/** The time/distance actuals a set row shows for its kind. */
function timedFieldsFor(kind: TrackingKind, modes: string[]): (typeof CARDIO_FIELDS)[number][] {
  if (kind === 'cardio') return CARDIO_FIELDS.filter((f) => f.modes.some((m) => modes.includes(m)));
  if (kind === 'hold') return [HOLD_FIELD];
  if (kind === 'carry') return CARDIO_FIELDS.filter((f) => f.key === 'distance' || f.key === 'duration_seconds');
  return [];
}

const DISTANCE_UNITS: WorkoutDistanceUnit[] = ['km', 'm', 'mile'];
const SPEED_UNITS: WorkoutSpeedUnit[] = ['kmh', 'mph'];

/** One chip in the "Previous" strip. Strength keeps kg × reps; a cardio set
 *  reads back only the numbers that were actually logged, joined by ·. */
function previousChip(ps: WorkoutSet): string {
  const parts: string[] = [];
  if (ps.duration_seconds != null) parts.push(formatDuration(ps.duration_seconds));
  if (ps.distance != null) parts.push(`${ps.distance} ${ps.distance_unit ?? ''}`.trim());
  if (ps.average_speed != null) parts.push(`${ps.average_speed} ${ps.speed_unit ?? ''}`.trim());
  if (ps.calories_burned != null) parts.push(`${ps.calories_burned} cal`);
  if (ps.average_heart_rate != null) parts.push(`${ps.average_heart_rate} bpm`);
  if (ps.cadence != null) parts.push(`${ps.cadence} rpm`);
  if (ps.steps_completed != null) parts.push(`${ps.steps_completed} steps`);
  if (ps.floors_completed != null) parts.push(`${ps.floors_completed} fl`);
  if (ps.rounds_completed != null) parts.push(`×${ps.rounds_completed}`);
  // A weighted hold or a carry: the load is half of what was done.
  if (parts.length > 0 && ps.weight_kg != null) parts.push(`${ps.weight_kg} kg`);
  if (parts.length > 0) return parts.join(' · ');
  return `${ps.weight_kg ?? '—'}kg × ${ps.reps ?? '—'}`;
}

export default function WorkoutSessionPage({ params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const { id, sessionId } = use(params);
  return <Guard><SessionLogger clientId={id} sessionId={sessionId} /></Guard>;
}

function SessionLogger({ clientId, sessionId }: { clientId: string; sessionId: string }) {
  const router = useRouter();
  const { toast } = useToast();

  const [session, setSession] = useState<WorkoutSessionDetail | null>(null);
  const [programme, setProgramme] = useState<WorkoutSessionProgramme | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [programmePickerOpen, setProgrammePickerOpen] = useState(false);
  const [previousByExercise, setPreviousByExercise] = useState<Record<string, WorkoutPreviousExercise | null>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // Exercise id → were ALL of its sets done at the last refresh? A block that
  // has just crossed over folds away and hands the screen to the next one.
  const allDoneRef = useRef<Record<string, boolean>>({});
  const [savingHeader, setSavingHeader] = useState(false);
  const [headerOpen, setHeaderOpen] = useState(false);
  const [dayOptions, setDayOptions] = useState<string[]>([]);
  const [loadingPlanned, setLoadingPlanned] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [voiding, setVoiding] = useState(false);
  const [reversing, setReversing] = useState(false);

  /** Undo a trainer-confirmed completion; the server compensates any ledger use. */
  const handleReverseCompletion = async () => {
    if (reversing) return;
    const reason = window.prompt(
      'Why is this completion being reversed? The workout returns to In Progress and any session credit used is restored.',
      '',
    );
    if (reason === null) return;
    if (reason.trim().length > 500) {
      toast.error('Keep the reason to 500 characters.');
      return;
    }
    setReversing(true);
    try {
      await api.progress.workoutLog.sessions.reverseCompletion(sessionId, { reason: reason.trim() });
      toast.success('Completion reversed.');
      loadSession();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not reverse this completion.'));
    } finally {
      setReversing(false);
    }
  };

  /** Retire a submitted member workout: it stays on file but stops counting. */
  const handleVoidSession = async () => {
    if (voiding) return;
    const reason = window.prompt(
      'Why is this workout being voided? It stays in the record, but it stops counting toward volume, PRs and history.',
      '',
    );
    if (reason === null) return;
    setVoiding(true);
    try {
      await api.progress.workoutLog.sessions.void(sessionId, { reason: reason.trim() });
      toast.success('Workout voided.');
      loadSession();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not void this workout.'));
    } finally {
      setVoiding(false);
    }
  };

  /** Hand a submitted workout back to the member so they can fix it. */
  const handleReopenSession = async () => {
    if (!window.confirm('Reopen this workout for correction? The member can edit and resubmit it, and the review is cleared.')) return;
    try {
      await api.progress.workoutLog.sessions.reopen(sessionId);
      toast.success('Workout reopened for the member.');
      loadSession();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not reopen this workout.'));
    }
  };

  const handleDeleteSession = async () => {
    if (deleting) return;
    if (!window.confirm('Delete this session and every set logged in it? This cannot be undone.')) return;
    setDeleting(true);
    try {
      await api.progress.workoutLog.sessions.delete(sessionId);
      toast.success('Session deleted.');
      router.push(`/pt-os/clients/${clientId}/workout-log`);
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not delete session.'));
    } finally {
      setDeleting(false);
    }
  };

  // A member's workout is theirs: the trainer reads and reviews it, never
  // edits its exercises or sets — whether it is still in progress in the
  // member app or already submitted. The server refuses those writes too
  // (409); this keeps the page from offering controls that cannot work.
  //
  // The PROGRAMME is not the member's log. `programme` is the live plan day
  // behind the session, and the trainer can edit it from here even when the
  // session itself is locked. The two write paths never meet.
  const locked = session?.source === 'member';
  // Trainer-led sessions snapshot their prescription too (POST /workout-log/sessions),
  // so a snapshot source alone is not a member review screen: only a member
  // session's snapshot is the read-only record. A trainer session's card is
  // still today's working plan and keeps Load All / + Add.
  const snapshotOnly = locked && session?.planned?.source === 'snapshot';
  const canEditProgramme = Boolean(programme?.editable && programme.plan_id);
  // A snapshot card has no plan_id of its own; the live programme carries it.
  const plannedPlanId = session?.planned?.plan_id ?? programme?.plan_id;

  // Only the FIRST load may blank the page.
  //
  // Every set edit calls loadSession() to pick the server's recomputed totals
  // and PR flags back up. It used to raise `loading` each time, and `loading`
  // returns a centred spinner INSTEAD of the whole session — so tapping + on a
  // set in the third exercise swapped the page for a spinner and swapped it
  // back, leaving the browser nothing to anchor scroll to. It landed back at
  // the top, on every tap and every time a field lost focus. Mid-workout that
  // makes the screen unusable: you are at the bottom of a long list, logging.
  const hasLoaded = useRef(false);

  // Through a ref rather than a dependency. loadSession drives a useEffect, so
  // if `toast` ever stopped being memoised, taking it as a dep would refetch
  // the session on every render — an infinite loop on a live page, in the
  // middle of a workout. It is stable today; this makes that not matter.
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const loadSession = useCallback(async () => {
    const first = !hasLoaded.current;
    if (first) { setLoading(true); setLoadError(''); }
    try {
      const res = await api.progress.workoutLog.sessions.get(sessionId);
      const data = res?.data;
      if (!data) { if (first) setLoadError('Session not found.'); return; }
      hasLoaded.current = true;
      setSession((prev) => {
        // First load only: a brand-new session (no program/day set yet) opens
        // the header form immediately so nothing blocks getting straight to it.
        if (!prev) setHeaderOpen(!data.program_name && !data.workout_day);
        return data;
      });
      // The live programme day, when this session is linked to one. This is
      // what the programme editor below writes to; it is never the member's
      // session exercises.
      setProgramme(data.programme ?? null);
      const doneNow: Record<string, boolean> = {};
      data.exercises.forEach((ex) => {
        doneNow[ex.id] = ex.sets.length > 0 && ex.sets.every((st) => st.completed);
      });
      // Only a transition false → true folds a block. An exercise that was
      // already complete when the page opened stays as the trainer left it.
      const justFinished = data.exercises.find((ex) => doneNow[ex.id] && allDoneRef.current[ex.id] === false);
      allDoneRef.current = doneNow;
      setExpanded((prev) => {
        const next = { ...prev };
        data.exercises.forEach((ex) => { if (next[ex.id] === undefined) next[ex.id] = true; });
        if (justFinished) {
          next[justFinished.id] = false;
          const following = data.exercises[data.exercises.indexOf(justFinished) + 1];
          if (following) next[following.id] = true;
        }
        return next;
      });
    } catch (err: unknown) {
      const msg = errorMessage(err, 'Failed to load session.');
      // A background refresh that fails must not throw away a session the
      // trainer is part-way through logging — the set itself already saved,
      // this call was only fetching the recomputed totals.
      if (first) setLoadError(msg);
      else toastRef.current.error('Could not refresh totals. Your sets are saved.');
    } finally {
      if (first) setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => { loadSession(); }, [loadSession]);

  const fetchPrevious = useCallback(async (ex: WorkoutSessionExercise) => {
    if (previousByExercise[ex.id] !== undefined) return;
    try {
      const res = await api.progress.workoutLog.previous({
        client_id: clientId,
        exclude_session_id: sessionId,
        ...(ex.exercise_id ? { exercise_id: ex.exercise_id } : { exercise_name: ex.exercise_name }),
      });
      setPreviousByExercise((prev) => ({ ...prev, [ex.id]: res?.data ?? null }));
    } catch {
      setPreviousByExercise((prev) => ({ ...prev, [ex.id]: null }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, sessionId]);

  useEffect(() => {
    if (!session) return;
    session.exercises.forEach((ex) => { fetchPrevious(ex); });
  }, [session, fetchPrevious]);

  useEffect(() => {
    if (!session?.workout_assignment_id) { setDayOptions([]); return; }
    api.progress.workoutLog.sessions.plannedDayOptions(sessionId)
      .then((res) => setDayOptions(res?.data ?? []))
      .catch(() => setDayOptions([]));
  }, [session?.workout_assignment_id, sessionId]);

  const handleAddPlannedExercise = async (planned: NonNullable<WorkoutSessionDetail['planned']>['exercises'][number]) => {
    const already = session?.exercises.some((ex) => planned.exercise_id && ex.exercise_id === planned.exercise_id);
    if (already) return;
    const res = await api.progress.workoutLog.exercises.add(sessionId, {
      exercise_id: planned.exercise_id || null,
      exercise_name: planned.name,
    });
    const newExerciseId = res?.data?.id;
    if (newExerciseId) {
      // A hold, carry or run is prefilled with its time/distance target, not
      // the reps column (which on those rows is only the table's default).
      const kind = effectiveKind(planned);
      const fields = kindFields(kind);
      const target = timedTargets(planned.config);
      const timed = {
        duration_seconds: fields.duration ? target.duration_seconds : null,
        distance: fields.distance ? target.distance : null,
        distance_unit: fields.distance && target.distance != null ? target.distance_unit : null,
      };
      // Cardio is one continuous effort unless the trainer asked for rounds.
      const count = kind === 'cardio' ? Math.max(1, Math.min(planned.sets || 1, 20)) : planned.sets;
      for (let i = 1; i <= count; i++) {
        await api.progress.workoutLog.sets.add(newExerciseId, {
          set_number: i, reps: fields.reps ? planned.reps : null, rest_seconds: planned.rest_seconds, completed: false,
          ...timed,
          // The prescribed load for the week the client is actually in, which
          // the server resolved. Prefilling it is the entire payoff of the
          // progression rule: a trainer who has to retype "65" every set has
          // been given a spreadsheet, not a programme. It stays editable —
          // this is what was ASKED for, and the log records what was done.
          weight_kg: fields.load === 'none' ? null : planned.target_weight ?? null,
          rpe: planned.rpe ?? null,
          tempo: planned.tempo ?? null,
        });
      }
    }
  };

  const handleLoadOnePlanned = async (planned: NonNullable<WorkoutSessionDetail['planned']>['exercises'][number]) => {
    setLoadingPlanned(true);
    try {
      await handleAddPlannedExercise(planned);
      await loadSession();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not load exercise.'));
    } finally {
      setLoadingPlanned(false);
    }
  };

  const handleLoadAllPlanned = async () => {
    if (!session?.planned) return;
    setLoadingPlanned(true);
    try {
      for (const planned of session.planned.exercises) {
        await handleAddPlannedExercise(planned);
      }
      await loadSession();
      toast.success('Loaded today\'s plan into the session.');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not load plan.'));
    } finally {
      setLoadingPlanned(false);
    }
  };

  const handleAddExercise = async (picked: { id: string; name: string }) => {
    try {
      const res = await api.progress.workoutLog.exercises.add(sessionId, {
        exercise_id: picked.id || null,
        exercise_name: picked.name,
      });
      if (res?.data) setExpanded((prev) => ({ ...prev, [res.data.id]: true }));
      await loadSession();

      if (!picked.id) {
        toast.success('Added to session only — custom exercises are not added to the plan.');
        return;
      }
      const planned = session?.planned;
      if (!planned || !plannedPlanId) {
        toast.success('Added to session only — this session has no linked plan.');
        return;
      }
      if (planned.exercises.some((ex) => ex.exercise_id === picked.id)) {
        toast.success('Added to session only — already in today\'s plan.');
        return;
      }
      try {
        await api.workouts.plans.exercises.add(plannedPlanId, {
          exercise_id: picked.id,
          day_of_week: planned.day_of_week,
          week_number: planned.week,
          sets: 3, reps: 12, rest_seconds: 60,
        });
        toast.success('Added to session and plan.');
      } catch {
        toast.error('Added to session, but the plan was not updated.');
      }
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not add exercise.'));
    }
  };

  const handleRemoveExercise = async (exerciseId: string) => {
    if (!window.confirm('Remove this exercise and all its logged sets?')) return;
    try {
      await api.progress.workoutLog.exercises.remove(exerciseId);
      await loadSession();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not remove exercise.'));
    }
  };

  const handleRemovePlanned = async (ex: WorkoutPlannedExercise) => {
    const planned = session?.planned;
    if (!planned || !plannedPlanId) {
      toast.error('This session has no linked plan to remove from.');
      return;
    }
    if (!ex.row_id) return;
    const week = planned.week ?? 1;
    const scope = week > 1 ? `from Week ${week} onwards` : 'in every week';
    if (!window.confirm(
      `Remove ${ex.name} from the plan? This changes the programme for every client assigned to this plan, ${scope}. Sets already logged in this session stay.`,
    )) return;
    try {
      await api.workouts.plans.exercises.remove(plannedPlanId, ex.row_id, week);
      await loadSession();
      toast.success('Removed from the plan.');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not update the plan.'));
    }
  };

  /**
   * Add to the LIVE programme, not to the member's session.
   *
   * This is the member-session path: `workout_session_exercises` is their log
   * and stays untouched. The plan API resolves the week, materialises it when
   * needed, and enforces that the plan belongs to this studio.
   */
  const handleAddProgrammeExercise = async (picked: { id: string; name: string }) => {
    if (!programme?.plan_id || !programme.editable) {
      toast.error('This programme cannot be edited.');
      return;
    }
    if (!picked.id) {
      toast.error('Custom exercises can be logged in a session, but a programme needs a library exercise.');
      return;
    }
    try {
      await api.workouts.plans.exercises.add(programme.plan_id, {
        exercise_id: picked.id,
        day_of_week: programme.day_of_week,
        week_number: programme.week,
        sets: 3, reps: 12, rest_seconds: 60,
      });
      await loadSession();
      toast.success('Added to the programme.');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not update the programme.'));
    }
  };

  const handleRemoveProgrammeExercise = async (ex: WorkoutPlannedExercise) => {
    if (!programme?.plan_id || !programme.editable) return;
    if (!ex.row_id) return;
    const scope = programme.week > 1 ? `from Week ${programme.week} onwards` : 'in every week';
    if (!window.confirm(
      `Remove ${ex.name} from the programme? This changes the plan for every client assigned to it, ${scope}. Logged sets stay exactly as they are.`,
    )) return;
    try {
      await api.workouts.plans.exercises.remove(programme.plan_id, ex.row_id, programme.week);
      await loadSession();
      toast.success('Removed from the programme.');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not update the programme.'));
    }
  };

  const handleHeaderSave = async (patch: Record<string, unknown>): Promise<boolean> => {
    if (!session) return false;
    // An empty date is not "no date": the column is NOT NULL and Postgres
    // rejects ''. Save the server's copy back instead of leaving a blank box
    // the database never accepted.
    if ('session_date' in patch && !String(patch.session_date ?? '').trim()) {
      toast.error('A workout session needs a date.');
      await loadSession();
      return false;
    }
    setSavingHeader(true);
    try {
      const res = await api.progress.workoutLog.sessions.update(session.id, patch);
      if (res?.data) setSession((prev) => (prev ? { ...prev, ...res.data } : prev));
      return true;
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not save. Your logged sets are safe.'));
      return false;
    } finally {
      setSavingHeader(false);
    }
  };

  // Finishing opens the summary rather than completing immediately. The old
  // one-tap finish threw away everything the session had just produced and
  // never asked for a trainer note — see components/.../SessionSummary.
  const handleFinish = () => setSummaryOpen(true);

  const handleConfirmFinish = async (patch: { notes: string | null; duration_minutes: number | null }) => {
    // A finished workout with nothing done is not a workout (training audit
    // T-8: 18 such sessions counted toward progress). Programme progress now
    // ignores them server-side; this says so before it happens rather than
    // letting the trainer wonder why the bar did not move.
    const anyDone = (session?.exercises ?? []).some((ex) => ex.sets?.some((st) => st.completed));
    if (!anyDone && !window.confirm(
      'No set is marked done in this session.\n\nFinish anyway? It will be saved, but it will not count toward the programme\'s progress.',
    )) return;
    await handleHeaderSave({ ...patch, status: 'completed' }).then((saved) => {
      // Closing the sheet on a failed PATCH told the trainer the workout was
      // completed and navigated away from one that was still open. Keep the
      // summary up so Finish can be tried again; the sets are already saved.
      if (!saved) return;
      setSummaryOpen(false);
      toast.success('Workout session completed.');
      router.push(`/pt-os/clients/${clientId}/workout-log`);
    });
  };

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 size={28} className="animate-spin" style={{ color: 'var(--brand)' }} /></div>;
  }
  if (loadError || !session) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <AlertCircle size={32} style={{ color: 'var(--danger-text)', margin: '0 auto 12px' }} />
        <p className="text-[14px] font-[600] text-slate-600">{loadError || 'Session not found.'}</p>
        <Button variant="outline" className="mt-4" onClick={loadSession}>Retry</Button>
      </div>
    );
  }

  const s = session.summary;
  const sessionMeta = [session.program_name, session.workout_day].filter(Boolean).join(' · ');
  const goToLog = () => router.push(`/pt-os/clients/${clientId}/workout-log`);
  const statusLabel = session.status === 'completed' ? 'Completed' : session.status === 'voided' ? 'Voided' : 'In Progress';

  return (
    <div className="pt-1 pb-40">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={goToLog} aria-label="Back to workout log"
            className="-ml-2 flex h-[44px] items-center gap-0.5 rounded-full pr-2 text-[15px] font-[600] transition active:opacity-60"
            style={{ color: 'var(--brand)' }}>
            <ChevronLeft size={24} />
            Back
          </button>
          <span className="text-[16px] font-[650]" style={{ color: 'var(--text-primary)' }}>Workout</span>
          <div className="flex items-center gap-0.5">
            {!locked && (
              <button type="button" onClick={() => setHeaderOpen((o) => !o)}
                aria-expanded={headerOpen}
                aria-label={headerOpen ? 'Close session details' : 'Edit session details'}
                className="flex h-[44px] w-[44px] items-center justify-center rounded-full transition active:opacity-60"
                style={{ color: 'var(--text-muted)' }}>
                {headerOpen ? <ChevronDown size={18} /> : <Pencil size={16} />}
              </button>
            )}
            <button type="button" onClick={goToLog}
              className="-mr-1 flex h-[44px] items-center rounded-full pl-1 text-[15px] font-[600] transition active:opacity-60"
              style={{ color: 'var(--brand)' }}>
              Save &amp; Exit
            </button>
          </div>
        </div>

        <header className="px-1 pt-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-[500]" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1.5 font-[600]" style={{ color: 'var(--text-secondary)' }}>
              {/* A dot as well as a colour: the states must not be
                  distinguishable by hue alone. */}
              <span className="h-1.5 w-1.5 rounded-full"
                style={{ background: session.status === 'completed' ? 'var(--success)' : session.status === 'voided' ? 'var(--text-disabled)' : 'var(--warning)' }} />
              {statusLabel}
            </span>
            <span className="h-[3px] w-[3px] rounded-full" style={{ background: 'var(--border-3)' }} />
            <SessionClock
              plain
              startedAt={session.created_at}
              completed={session.status === 'completed'}
              durationMinutes={session.duration_minutes}
            />
            {session.planned?.week != null && (
              <>
                <span className="h-[3px] w-[3px] rounded-full" style={{ background: 'var(--border-3)' }} />
                <span>
                  Week {session.planned.week}
                  {session.planned.duration_weeks ? ` of ${session.planned.duration_weeks}` : ''}
                </span>
              </>
            )}
          </div>
          <h2 className="mt-3 text-[26px] font-[700] leading-[1.12] tracking-[-0.028em]" style={{ color: 'var(--text-primary)' }}>
            {sessionMeta || 'Workout Session'}
          </h2>
          <p className="mt-1.5 text-[13px] font-[500]" style={{ color: 'var(--text-muted)' }}>
            {fmtDate(session.session_date)}
          </p>
        </header>

        <div className="mt-4 space-y-4">
          {session.review_status === 'pending' && (
            <ReviewPanel detail={session} onReviewed={loadSession} />
          )}

          {/* The editable detail, unchanged in behaviour: still a disclosure,
              so the exercises stay reachable without scrolling past a wall of
              fields. */}
          <AnimatePresence initial={false}>
            {headerOpen && !locked && (
              <m.div
                initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: EASE }}
                className="overflow-hidden"
              >
                <div className="space-y-4 rounded-[20px] p-4"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <FloatInput label="Date" type="date" value={dbDay(session.session_date)}
                      onChange={(v) => setSession((p) => (p ? { ...p, session_date: v } : p))}
                      onBlur={() => handleHeaderSave({ session_date: session.session_date })} />
                    {session.workout_assignment_id ? (
                      <div>
                        <p className="mb-1.5 text-[10.5px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Program</p>
                        <p className="rounded-[10px] px-3 py-2.5 text-[13px] font-[650]" style={{ background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>{session.program_name}</p>
                      </div>
                    ) : (
                      <FloatInput label="Program Name" value={session.program_name || ''}
                        onChange={(v) => setSession((p) => (p ? { ...p, program_name: v } : p))}
                        onBlur={() => handleHeaderSave({ program_name: session.program_name || null })} />
                    )}
                    {session.workout_assignment_id && dayOptions.length > 0 ? (
                      <div>
                        <label htmlFor="wl-day" className="mb-1.5 block text-[10.5px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Workout Day</label>
                        <select id="wl-day" value={session.workout_day || ''}
                          onChange={(e) => { setSession((p) => (p ? { ...p, workout_day: e.target.value } : p)); handleHeaderSave({ workout_day: e.target.value || null }); }}
                          className="w-full rounded-[10px] px-3 py-2.5 text-[13px] font-[650] outline-none" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                          <option value="">Select a day…</option>
                          {dayOptions.map((day) => <option key={day} value={day}>{day}</option>)}
                        </select>
                      </div>
                    ) : (
                      <FloatInput label="Workout Day" value={session.workout_day || ''}
                        onChange={(v) => setSession((p) => (p ? { ...p, workout_day: v } : p))}
                        onBlur={() => handleHeaderSave({ workout_day: session.workout_day || null })} />
                    )}
                  </div>
                  <FloatInput label="Notes" multiline autoGrow value={session.notes || ''}
                    onChange={(v) => setSession((p) => (p ? { ...p, notes: v } : p))}
                    onBlur={() => handleHeaderSave({ notes: session.notes || null })} />
                  <FloatInput label="Duration (minutes)" numeric="decimal" value={session.duration_minutes != null ? String(session.duration_minutes) : ''}
                    onChange={(v) => setSession((p) => (p ? { ...p, duration_minutes: v ? Number(v) : null } : p))}
                    onBlur={() => handleHeaderSave({ duration_minutes: session.duration_minutes })} />
                  {savingHeader && <p className="text-[11px] font-[500]" style={{ color: 'var(--text-muted)' }}>Saving…</p>}
                </div>
              </m.div>
            )}
          </AnimatePresence>

          {/* Exercises — the active work comes first, one focused card each. */}
          <div className="space-y-4">
            {session.exercises.map((ex) => {
              const plannedEx = session.planned?.exercises.find((pe) =>
                ex.exercise_id ? pe.exercise_id === ex.exercise_id : pe.name === ex.exercise_name);
              const target = plannedEx
                ? describePrescription({
                    kind: effectiveKind(plannedEx),
                    sets: plannedEx.sets,
                    reps: plannedEx.reps,
                    target_weight: plannedEx.target_weight,
                    ...timedTargets(plannedEx.config),
                  }) || null
                : null;
              return (
                <ExerciseBlock
                  key={ex.id}
                  exercise={ex}
                  target={target}
                  previous={previousByExercise[ex.id]}
                  expanded={Boolean(expanded[ex.id])}
                  onToggle={() => setExpanded((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))}
                  onRemove={() => handleRemoveExercise(ex.id)}
                  onChanged={loadSession}
                  locked={locked}
                />
              );
            })}
            {session.exercises.length === 0 && (
              <div className="rounded-[20px] px-4 py-9 text-center"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                <Dumbbell size={24} style={{ color: 'var(--text-disabled)', margin: '0 auto 8px' }} />
                <p className="text-[14px] font-[500]" style={{ color: 'var(--text-muted)' }}>No exercises logged yet.</p>
              </div>
            )}
          </div>

          {!locked && (
            <button type="button" onClick={() => setPickerOpen(true)}
              className="flex h-[48px] w-full items-center justify-center gap-1.5 rounded-[16px] text-[15px] font-[600] transition active:scale-[0.99]"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--brand)', boxShadow: 'var(--shadow-card)' }}>
              <Plus size={16} />
              Add Exercise
            </button>
          )}

          {/* Planned for Today — prescribed exercises for this plan/day, when linked */}
          {session.planned && session.planned.exercises.length > 0 && (
            <section className="pt-2">
              <div className="mb-2 flex items-center justify-between gap-3 px-1">
                <div className="min-w-0">
                  <p className="text-[11.5px] font-[600] uppercase tracking-[0.06em]" style={{ color: 'var(--text-muted)' }}>
                    {snapshotOnly ? 'Prescribed at start' : 'Planned for Today'}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] font-[600]" style={{ color: 'var(--text-secondary)' }}>
                    {session.planned.plan_name}
                    {session.planned.week != null && (
                      <> · Week {session.planned.week}{session.planned.duration_weeks ? ` of ${session.planned.duration_weeks}` : ''}</>
                    )}
                    {session.planned.source === 'override' ? ' · written for this week' : ''}
                  </p>
                </div>
                {/* A member session's card is a record of what they were shown.
                    Loading it into their log is the write the member-session
                    lock refuses, so the control is not offered. */}
                {!snapshotOnly && (
                  <button type="button" onClick={handleLoadAllPlanned} disabled={loadingPlanned}
                    className="flex h-[44px] shrink-0 items-center gap-1.5 rounded-full px-2 text-[14px] font-[600] transition active:opacity-60 disabled:opacity-50"
                    style={{ color: 'var(--brand)' }}>
                    <Layers size={14} /> Load All
                  </button>
                )}
              </div>
              <div className="overflow-hidden rounded-[20px]"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                {session.planned.exercises.map((ex, i) => {
                  const alreadyAdded = ex.exercise_id ? session.exercises.some((se) => se.exercise_id === ex.exercise_id) : false;
                  return (
                    <div key={`${ex.exercise_id || ex.name}-${i}`}
                      className="flex items-center gap-2 px-4 py-3"
                      style={{ borderTop: i > 0 ? '1px solid var(--border)' : undefined }}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15.5px] font-[600] tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>{ex.name}</p>
                        {/* The load belongs here. It used to be dropped: the
                            server resolved the week's prescribed weight and the
                            card showed only sets × reps, so the one number that
                            changes from week to week was invisible on the only
                            screen used at the rack. */}
                        <PrescriptionLine ex={ex} />
                      </div>
                      {!snapshotOnly && (
                        <div className="flex flex-shrink-0 items-center gap-0.5">
                          <button type="button" onClick={() => handleRemovePlanned(ex)} aria-label={`Remove ${ex.name} from plan`}
                            className="flex h-[44px] w-[36px] items-center justify-center rounded-full transition active:opacity-60">
                            <Trash2 size={15} style={{ color: 'var(--text-disabled)' }} />
                          </button>
                          <button type="button" onClick={() => handleLoadOnePlanned(ex)} disabled={loadingPlanned || alreadyAdded}
                            className="flex h-[36px] flex-shrink-0 items-center rounded-full px-3.5 text-[13.5px] font-[600] transition active:scale-[0.97] disabled:opacity-60"
                            style={{ background: alreadyAdded ? 'var(--bg-subtle)' : 'var(--brand-soft)', color: alreadyAdded ? 'var(--text-disabled)' : 'var(--text-brand)' }}>
                            {alreadyAdded ? 'Added' : '+ Add'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {snapshotOnly && (
                <p className="mt-2 px-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  This is the prescription the member started with. Edit the live programme below —
                  their logged sets stay as they are.
                </p>
              )}
            </section>
          )}

          {/* The live programme behind a member session.
              `planned` above is the snapshot the member was shown; this is what
              the plan says now, and the only thing the edit controls write to.
              A studio session's planned card is already live, so this would be
              a duplicate there. */}
          {programme && (!session.planned || snapshotOnly) && (
            <section className="pt-2">
              <div className="mb-2 px-1">
                <p className="truncate text-[11.5px] font-[600] uppercase tracking-[0.06em]" style={{ color: 'var(--text-muted)' }}>
                  Programme — {programme.plan_name}
                </p>
                <p className="mt-0.5 text-[13px] font-[500]" style={{ color: 'var(--text-muted)' }}>
                  Week {programme.week}
                  {programme.duration_weeks ? ` of ${programme.duration_weeks}` : ''}
                  {programme.source === 'override' ? ' · written for this week' : ''}
                  {' · '}changes the shared plan
                </p>
              </div>

              <div className="overflow-hidden rounded-[20px]"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                {programme.exercises.length === 0 ? (
                  <p className="px-4 py-4 text-[14px]" style={{ color: 'var(--text-muted)' }}>
                    No exercises on this programme day yet.
                  </p>
                ) : (
                  <div>
                    {programme.exercises.map((ex, i) => (
                      <div key={ex.row_id || `${ex.exercise_id || ex.name}-${i}`}
                        className="flex items-center gap-2 px-4 py-3"
                        style={{ borderTop: i > 0 ? '1px solid var(--border)' : undefined }}>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15.5px] font-[600] tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>{ex.name}</p>
                          <PrescriptionLine ex={ex} />
                        </div>
                        {canEditProgramme && ex.row_id && (
                          <button type="button" onClick={() => handleRemoveProgrammeExercise(ex)} aria-label={`Remove ${ex.name} from programme`}
                            className="flex h-[44px] w-[36px] flex-shrink-0 items-center justify-center rounded-full transition active:opacity-60">
                            <Trash2 size={15} style={{ color: 'var(--text-disabled)' }} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {canEditProgramme ? (
                <Button variant="outline" iconLeft={<Plus size={14} />}
                  onClick={() => setProgrammePickerOpen(true)} className="mt-3 h-[46px] w-full rounded-[16px]">
                  Add to programme
                </Button>
              ) : (
                <p className="mt-3 px-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  This is a shared platform template. It can be assigned, but only the studio that owns it can change its exercises.
                </p>
              )}
              <p className="mt-2 px-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Changes apply to the live programme for every client on this plan. Logged sets are
                not changed; a workout already in progress keeps the prescription it started with.
              </p>
            </section>
          )}

          <div className="pt-1">
            {session.source === 'member' ? (
              // A member's submission is immutable by design, so Delete is not
              // offered. These are the two ways it can still be corrected.
              session.status === 'completed' && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => void handleReopenSession()}
                    className="h-[46px] flex-1 rounded-[16px] text-[13px] font-[600] transition active:opacity-70"
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                    Reopen for correction
                  </button>
                  <button type="button" onClick={() => void handleVoidSession()} disabled={voiding}
                    className="h-[46px] flex-1 rounded-[16px] text-[13px] font-[600] transition active:opacity-70 disabled:opacity-50"
                    style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)' }}>
                    {voiding ? 'Voiding…' : 'Void this workout'}
                  </button>
                </div>
              )
            ) : (
              <>
                {session.status === 'completed' && (
                  <button type="button" onClick={() => void handleReverseCompletion()} disabled={reversing}
                    className="mb-2 flex h-[46px] w-full items-center justify-center rounded-[16px] text-[13px] font-[600] transition active:opacity-70 disabled:opacity-50"
                    style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
                    {reversing ? 'Reversing…' : 'Reverse completion'}
                  </button>
                )}
                <button type="button" onClick={() => void handleDeleteSession()} disabled={deleting}
                  className="flex h-[44px] w-full items-center justify-center rounded-full text-center text-[13px] font-[600] transition active:opacity-60 disabled:opacity-50"
                  style={{ color: 'var(--danger-text)' }}>
                  {deleting ? 'Deleting…' : 'Delete this session'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <SessionSummary
        session={session}
        open={summaryOpen}
        onCancel={() => setSummaryOpen(false)}
        onFinish={handleConfirmFinish}
      />

      <ExercisePicker open={pickerOpen} onClose={() => setPickerOpen(false)} onSelect={handleAddExercise} allowCustom />
      <ExercisePicker
        open={programmePickerOpen}
        onClose={() => setProgrammePickerOpen(false)}
        onSelect={handleAddProgrammeExercise}
        existingIds={programme?.exercises.map((ex) => ex.exercise_id).filter((id): id is string => Boolean(id)) ?? []}
      />

      {/* Floating summary + finish capsule, like the journal's foot */}
      <div className="page-action-bar"
        style={{ background: 'linear-gradient(to top, var(--bg-canvas) 70%, transparent)' }}>
        <div className="mx-auto max-w-2xl px-4 pb-3 pt-3 sm:px-4">
          <div className="flex items-center justify-between gap-3 rounded-[26px] border py-2 pl-4 pr-2 backdrop-blur-xl"
            style={{
              background: 'var(--glass-bg)',
              borderColor: 'var(--glass-border)',
              boxShadow: 'var(--glass-shadow)',
            }}>
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-[650] leading-tight" style={{ color: 'var(--text-primary)' }}>
                {s.exercises_completed} of {s.exercises_total} exercises
              </p>
              <p className="mt-0.5 truncate text-[11.5px] font-[500] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {s.total_sets} sets · {Math.round(s.total_volume)} kg · {s.total_reps} reps · Avg RPE {s.avg_rpe ?? '—'}
              </p>
            </div>
            <button type="button" onClick={handleFinish}
              disabled={session.status !== 'in_progress' && session.status !== 'abandoned'}
              aria-label={session.status === 'completed' ? 'Completed' : session.status === 'voided' ? 'Voided' : 'Finish Workout'}
              className="flex h-[46px] shrink-0 items-center gap-1.5 rounded-full px-5 text-[15px] font-[650] text-white transition active:scale-[0.98] disabled:opacity-60"
              style={{ background: 'var(--brand)', boxShadow: 'var(--shadow-brand)' }}>
              <Check size={16} strokeWidth={3} />
              {session.status === 'completed' ? 'Completed' : session.status === 'voided' ? 'Voided' : 'Finish'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The prescription line shared by the planned card and the live programme card. */
function PrescriptionLine({ ex }: { ex: WorkoutPlannedExercise }) {
  return (
    <p className="mt-0.5 text-[13px] font-[500] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
      {describePrescription({
        kind: effectiveKind(ex),
        sets: ex.sets, reps: ex.reps, target_weight: ex.target_weight,
        ...timedTargets(ex.config),
      }) || 'No target'}
      {ex.rpe != null ? ` · RPE ${ex.rpe}` : ''}
      {ex.rir != null ? ` · RIR ${ex.rir}` : ''}
      {ex.warmup_sets ? ` · ${ex.warmup_sets} warm-up ${ex.warmup_sets === 1 ? 'set' : 'sets'}` : ''}
      {ex.superset_group ? ` · Superset ${ex.superset_group}` : ''} target
    </p>
  );
}

/* ─────────────────────────────────────────────────────── EXERCISE BLOCK */
interface ExerciseBlockProps {
  exercise: WorkoutSessionExercise;
  /** Prescription for today, when the session is linked to a plan. */
  target?: string | null;
  previous: WorkoutPreviousExercise | null | undefined;
  expanded: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onChanged: () => Promise<void>;
  /** A submitted member session — show it, do not edit it. */
  locked?: boolean;
}

function ExerciseBlock({ exercise, target, previous, expanded, onToggle, onRemove, onChanged, locked = false }: ExerciseBlockProps) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const nextSetNumber = Math.max(0, ...exercise.sets.map((s) => s.set_number)) + 1;
  // Rest is already stored per set by the prescription. It was never shown,
  // so the one number a trainer needs between sets lived only in the plan.
  const restSeconds = exercise.sets.find((s) => s.rest_seconds != null)?.rest_seconds;

  // What this exercise can be logged AS: its library tracking mode (load ×
  // reps, bodyweight reps, hold, carry, cardio). Rows without a library
  // exercise — ad-hoc names — fall back to load × reps.
  const kind = trackingKind(exercise.prescription_mode_primary, exercise.exercise_type);
  const cardioModes = exercise.prescription_mode_allowed?.length
    ? exercise.prescription_mode_allowed
    : exercise.prescription_mode_primary
      ? [exercise.prescription_mode_primary]
      : [];

  const handleAddSet = async (prefill?: Partial<WorkoutSet>) => {
    setBusy(true);
    try {
      await api.progress.workoutLog.sets.add(exercise.id, {
        set_number: nextSetNumber,
        weight_kg: prefill?.weight_kg ?? null,
        reps: prefill?.reps ?? null,
        rpe: prefill?.rpe ?? null,
        rir: prefill?.rir ?? null,
        tempo: prefill?.tempo ?? null,
        rest_seconds: prefill?.rest_seconds ?? null,
        completed: false,
        ...Object.fromEntries(CARDIO_PASSTHROUGH_KEYS.map((key) => [key, prefill?.[key] ?? null])),
      });
      await onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not add set.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicateLast = () => {
    const last = exercise.sets[exercise.sets.length - 1];
    if (!last) { handleAddSet(); return; }
    handleAddSet({
      weight_kg: last.weight_kg, reps: last.reps, rpe: last.rpe, rir: last.rir, tempo: last.tempo, rest_seconds: last.rest_seconds,
      ...Object.fromEntries(CARDIO_PASSTHROUGH_KEYS.map((key) => [key, last[key]])),
    });
  };

  const handleAutoFillPrevious = async () => {
    if (!previous || previous.sets.length === 0) { toast.info('No previous workout data for this exercise.'); return; }
    setBusy(true);
    try {
      let n = Math.max(0, ...exercise.sets.map((s) => s.set_number));
      for (const ps of previous.sets) {
        n += 1;
        await api.progress.workoutLog.sets.add(exercise.id, {
          set_number: n, weight_kg: ps.weight_kg, reps: ps.reps, rpe: ps.rpe, rir: null, tempo: ps.tempo, rest_seconds: ps.rest_seconds, completed: false,
          ...Object.fromEntries(CARDIO_PASSTHROUGH_KEYS.map((key) => [key, ps[key]])),
        });
      }
      await onChanged();
      toast.success('Filled from previous workout.');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Auto-fill failed.'));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Tick every outstanding set on this exercise.
   *
   * Sequential, not Promise.all: each PATCH recomputes the PR flags against
   * everything logged before it, and firing four at once would have them race
   * to read the same "previous best" — four sets of 100 kg would each be
   * declared a weight PR.
   */
  const handleCompleteAll = async () => {
    const pending = exercise.sets.filter((s) => !s.completed);
    if (pending.length === 0) return;
    setBusy(true);
    try {
      for (const s of pending) {
        await api.progress.workoutLog.sets.update(s.id, { completed: true });
      }
      await onChanged();
    } catch (err: unknown) {
      // Partially applied is fine and visible — onChanged in the finally
      // repaints whatever did land, so the trainer sees where it stopped.
      toast.error(errorMessage(err, 'Could not mark those sets done.'));
      await onChanged();
    } finally {
      setBusy(false);
    }
  };

  const anyPr = exercise.sets.some((s) => s.is_pr_weight || s.is_pr_reps || s.is_pr_volume);
  const completedCount = exercise.sets.filter((s) => s.completed).length;
  const pendingCount = exercise.sets.filter((s) => !s.completed).length;
  const firstPendingId = exercise.sets.find((s) => !s.completed)?.id;
  const allDone = exercise.sets.length > 0 && completedCount === exercise.sets.length;

  return (
    <section className="rounded-[22px] px-4 py-1"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
      <div className="flex items-center gap-0.5">
        <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-2 py-3 text-left">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[21px] font-[650] leading-[1.15] tracking-[-0.024em]" style={{ color: 'var(--text-primary)' }}>
                {exercise.exercise_name}
              </span>
              {anyPr && (
                <span className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-[600]" style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
                  <Award size={11} /> PR
                </span>
              )}
              {allDone && (
                <span className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full"
                  style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] font-[500]" style={{ color: 'var(--text-muted)' }}>
              <span>
                {exercise.sets.length} set{exercise.sets.length !== 1 ? 's' : ''}
                {completedCount > 0 ? ` · ${completedCount}/${exercise.sets.length} done` : ''}
                {restSeconds ? ` · ${restSeconds}s rest` : ''}
              </span>
              {target && <span>· Target {target}</span>}
            </span>
          </span>
          <ChevronDown size={18} style={{ color: 'var(--text-disabled)', transform: expanded ? 'rotate(180deg)' : undefined, transition: 'transform 0.2s' }} />
        </button>
        {!locked && (
          <button type="button" onClick={onRemove} aria-label="Remove exercise"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:opacity-60"
            style={{ color: 'var(--text-disabled)' }}>
            <Trash2 size={15} />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: EASE }}>
            <fieldset disabled={locked} className="min-w-0 pb-3">
              {previous && previous.sets.length > 0 && (
                <div className="flex items-center justify-between gap-2 border-b pb-1" style={{ borderColor: 'var(--border)' }}>
                  <p className="min-w-0 text-[12.5px] font-[500] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> Last time
                      <span className="font-[600]" style={{ color: 'var(--text-secondary)' }}>
                        {previous.sets.map(previousChip).join(' · ')}
                      </span>
                    </span>
                  </p>
                  <button type="button" onClick={handleAutoFillPrevious} disabled={busy}
                    className="-my-2 flex h-[44px] shrink-0 items-center rounded-full px-2 text-[13.5px] font-[600] transition active:opacity-60 disabled:opacity-40"
                    style={{ color: 'var(--brand)' }}>
                    Use last
                  </button>
                </div>
              )}

              <div>
                {exercise.sets.map((set) => (
                  <SetRow key={set.id} set={set} kind={kind} modes={cardioModes} onChanged={onChanged} current={set.id === firstPendingId} />
                ))}
                {exercise.sets.length === 0 && (
                  <p className="border-b py-3 text-[13px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                    No sets yet.
                  </p>
                )}
              </div>

              {/*
                ── One tap for the ordinary case ─────────────────────────
                Loading a planned exercise creates its sets already filled
                with the prescribed weight and reps and all UNTICKED, so a
                client who did exactly what was written still costs the
                trainer one tap per set — four taps to record "as planned",
                mid-session, holding a phone.
                That is the friction behind 44 sets created and 3 ticked.
                This marks the outstanding ones done in one go; anything
                that did NOT go to plan is edited set by set, which is the
                rarer case and the one worth the taps.
              */}
              {pendingCount > 0 && (
                <button
                  onClick={handleCompleteAll}
                  disabled={busy}
                  className="mt-3 flex h-[50px] w-full items-center justify-center gap-2 rounded-[16px] text-[15.5px] font-[650] text-white transition active:scale-[0.99] disabled:opacity-60"
                  style={{ background: 'var(--brand)', boxShadow: 'var(--shadow-brand)' }}
                >
                  <Check size={17} strokeWidth={3} />
                  {pendingCount === 1 ? 'Complete set' : `Complete ${pendingCount} sets`}
                </button>
              )}

              {/*
                Text actions instead of boxed buttons. Touch targets stay at
                44px: the screen is used standing up, one-handed, between sets.
              */}
              <div className="mt-1 flex items-center justify-between gap-1">
                <button type="button" onClick={() => handleAddSet()} disabled={busy}
                  className="flex h-[46px] items-center gap-2 rounded-full pl-0.5 pr-2 text-[14px] font-[600] transition active:opacity-60 disabled:opacity-50"
                  style={{ color: 'var(--brand)' }}>
                  <span className="flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--brand-soft)' }}>
                    <Plus size={14} />
                  </span>
                  Add Set
                </button>

                {exercise.sets.length > 0 && (
                  <button type="button" onClick={handleDuplicateLast} disabled={busy}
                    className="flex h-[46px] items-center gap-1.5 rounded-full px-2 text-[13.5px] font-[500] transition active:opacity-60 disabled:opacity-35"
                    style={{ color: 'var(--text-muted)' }}>
                    <Copy size={13} /> Duplicate Last
                  </button>
                )}
              </div>
            </fieldset>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ─────────────────────────────────────────────────────── SET ROW */
// Card-per-set, not a dense grid row: big +/- steppers and a large
// completion target are the whole point of "easy to fill" on a phone —
// weight/reps are what get logged on nearly every set, so they get the
// most tappable real estate; RPE/RIR are secondary, smaller fields below.
//
// Cardio sets swap the strength fields for the actuals this exercise's
// prescription vocabulary publishes — duration/distance/speed/calories/
// heart-rate/cadence/steps/floors/rounds — driven by the allowed modes the
// server sends with each exercise. Nothing here is hard-coded per exercise.
/** The cardio actuals a set row edits, keyed like CARDIO_FIELDS. */
const CARDIO_KEYS = [
  'duration_seconds', 'distance', 'average_speed', 'calories_burned',
  'average_heart_rate', 'cadence', 'steps_completed', 'floors_completed', 'rounds_completed',
] as const;

/**
 * A set as its row's inputs show it: every editable value as the string the
 * field holds, units included. Duration is shown in minutes.
 */
function setFields(set: WorkoutSet, kind: TrackingKind = 'cardio'): Record<string, string> {
  const str = (v: number | null | undefined) => (v != null ? String(v) : '');
  const fields: Record<string, string> = {
    weight_kg: str(set.weight_kg),
    reps: str(set.reps),
    rpe: str(set.rpe),
    rir: str(set.rir),
    // A carry is measured in metres; a run in kilometres.
    distance_unit: set.distance_unit ?? (kind === 'carry' ? 'm' : 'km'),
    speed_unit: set.speed_unit ?? 'kmh',
  };
  for (const k of CARDIO_KEYS) {
    const v = set[k] as number | null | undefined;
    fields[k] = k === 'duration_seconds' && kind !== 'hold'
      ? (v != null ? String(Math.round((v / 60) * 10) / 10) : '')
      : str(v);
  }
  return fields;
}

function SetRow({ set, kind, modes, onChanged, current = false }: {
  set: WorkoutSet; kind: TrackingKind; modes: string[]; onChanged: () => Promise<void>; current?: boolean;
}) {
  const { toast } = useToast();
  const isCardio = kind === 'cardio';
  const shape = kindFields(kind);
  const initial = setFields(set, kind);
  const [weight, setWeight] = useState(initial.weight_kg);
  const [reps, setReps] = useState(initial.reps);
  const [rpe, setRpe] = useState(initial.rpe);
  const [rir, setRir] = useState(initial.rir);
  const [saving, setSaving] = useState(false);

  // Cardio actuals, keyed like CARDIO_FIELDS. Duration is edited in minutes
  // and stored as seconds; distance/speed carry a unit select beside them.
  const [cardio, setCardio] = useState<Record<string, string>>(() =>
    Object.fromEntries(CARDIO_KEYS.map((k) => [k, initial[k]])),
  );
  const [distUnit, setDistUnit] = useState<WorkoutDistanceUnit>(initial.distance_unit as WorkoutDistanceUnit);
  const [speedUnit, setSpeedUnit] = useState<WorkoutSpeedUnit>(initial.speed_unit as WorkoutSpeedUnit);

  /**
   * What the server last said this set holds, as the fields would show it.
   *
   * The re-seed below compares against this and writes ONLY the fields whose
   * server value changed. It used to rewrite every field whenever anything
   * changed, and that lost typing in two ways:
   *
   *  1. A refetch carrying a new value for one field (the distance just
   *     saved) reset the field beside it — the duration the trainer was part-
   *     way through typing — back to the stored value.
   *
   *  2. The effect also ran on mount. A passive effect runs after paint, so a
   *     keystroke landing between a row's first paint and that flush queued
   *     its update BEFORE the effect's, and the effect's stale value won. The
   *     box showed 30 again, the blur saved 1800, and nothing said a typed
   *     32.5 had been discarded. This is what workout-log-cardio.test.tsx
   *     caught intermittently ('expected 30 to be 32.5').
   *
   * Seeding the ref from the same values as the initial state makes the mount
   * run a no-op, and diffing per field means a server change touches only the
   * field it changed. A field the server DID change is still overwritten —
   * at that point the server is the authority (our own save landed, or
   * another device wrote).
   */
  const lastServer = useRef(initial);
  const server = setFields(set, kind);
  const serverKey = JSON.stringify(server);

  useEffect(() => {
    const next: Record<string, string> = JSON.parse(serverKey);
    const prev = lastServer.current;
    lastServer.current = next;
    const changed = Object.keys(next).filter((k) => next[k] !== prev[k]);
    if (changed.length === 0) return;

    const cardioChanged = changed.filter((k) => (CARDIO_KEYS as readonly string[]).includes(k));
    if (cardioChanged.length > 0) {
      setCardio((cur) => ({ ...cur, ...Object.fromEntries(cardioChanged.map((k) => [k, next[k]])) }));
    }
    for (const k of changed) {
      if (k === 'weight_kg') setWeight(next[k]);
      else if (k === 'reps') setReps(next[k]);
      else if (k === 'rpe') setRpe(next[k]);
      else if (k === 'rir') setRir(next[k]);
      else if (k === 'distance_unit') setDistUnit(next[k] as WorkoutDistanceUnit);
      else if (k === 'speed_unit') setSpeedUnit(next[k] as WorkoutSpeedUnit);
    }
  }, [serverKey]);

  const visibleCardioFields = timedFieldsFor(kind, modes);
  const showCardioRpe = isCardio && modes.includes('RPE');

  const save = async (patch: Record<string, unknown>) => {
    setSaving(true);
    try {
      await api.progress.workoutLog.sets.update(set.id, patch);
      await onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not save set.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await api.progress.workoutLog.sets.delete(set.id);
      await onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not delete set.'));
    }
  };

  /** Save one inline field unless it holds something unparseable. */
  const saveNum = (key: string, val: string) => {
    const v = inlineNumber(val);
    if (v === undefined) return;
    save({ [key]: v });
  };

  // One cardio actual per blur. Duration arrives in minutes and is stored as
  // seconds; distance/speed always travel with their unit — the DB refuses a
  // unitless distance, and clearing the number clears the unit with it so a
  // corrected entry never leaves a stray 'mile' behind.
  //
  // ── Why the value is passed in rather than read from state ───────────────
  //
  // Every blur handler in this row used to read its value out of the closure —
  // `cardio[field.key]` here, `weight`, `reps`, `rpe`, `rir` below — which is
  // the value as of the render the handler was CREATED in. onChange only
  // SCHEDULES a state update; if the blur is processed before React has
  // re-rendered, the handler is the previous render's and it saves the value
  // the field STARTED with.
  //
  // Not a near miss. Reproduced: a trainer types 32.5 minutes, tabs away, and
  // the only call that reaches the API carries 1800 — the pristine 30 — with
  // no second call correcting it. The input goes on showing 32.5, so the row
  // on screen and the row in the database disagree and nothing says so.
  //
  // It is timing-dependent, which is why it surfaced as an intermittent test
  // failure (about one run in six) rather than as a bug report. The same race
  // is reachable in a browser through autofill, paste-then-Tab, or any frame
  // where the render is delayed — a long session list on a mid-range phone,
  // which is exactly what this page runs on.
  //
  // The DOM is the authority on what the field holds. Reading the event's own
  // target removes the dependence on a render having flushed at all.
  const saveCardio = (field: (typeof CARDIO_FIELDS)[number], rawValue: string) => {
    const parsed = inlineNumber(rawValue);
    // Unparseable: leave the stored value and the typed text alone.
    if (parsed === undefined) return;
    let value: number | null = parsed;
    if (field.minutes && value != null) value = Math.round(value * 60);
    const patch: Record<string, unknown> = { [field.key]: value };
    if (field.unit === 'distance') patch.distance_unit = value == null ? null : distUnit;
    if (field.unit === 'speed') patch.speed_unit = value == null ? null : speedUnit;
    save(patch);
  };

  const saveDistanceUnit = (unit: WorkoutDistanceUnit) => {
    setDistUnit(unit);
    save({ distance_unit: unit });
  };
  const saveSpeedUnit = (unit: WorkoutSpeedUnit) => {
    setSpeedUnit(unit);
    save({ speed_unit: unit });
  };

  const adjustWeight = (delta: number) => {
    const cur = stepFrom(weight);
    if (cur === null) return;
    const next = Math.max(0, Math.round((cur + delta) * 2) / 2);
    setWeight(String(next));
    save({ weight_kg: next });
  };
  const adjustReps = (delta: number) => {
    const cur = stepFrom(reps);
    if (cur === null) return;
    const next = Math.max(0, cur + delta);
    setReps(String(next));
    save({ reps: next });
  };

  const isPr = set.is_pr_weight || set.is_pr_reps || set.is_pr_volume;
  const prLabel = [set.is_pr_weight && 'Weight', set.is_pr_reps && 'Reps', set.is_pr_volume && 'Volume'].filter(Boolean).join(' & ');
  const done = set.completed;
  const valueColor = done ? 'var(--text-primary)' : current ? 'var(--text-primary)' : 'var(--text-muted)';
  const tileBase = 'min-w-0 rounded-[14px] focus-within:ring-2 focus-within:ring-[var(--brand)]';
  const tileStyle = { background: 'var(--bg-subtle)' };

  return (
    <div className="border-b py-3" style={{ borderColor: 'var(--border)' }}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-[600]" style={{ color: current ? 'var(--brand)' : 'var(--text-secondary)' }}>
            Set {set.set_number}
          </span>
          {set.set_type === 'warmup' && (
            <span className="rounded-full px-2 py-0.5 text-[10px] font-[600]" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
              Warm-up
            </span>
          )}
          {isPr && (
            <span className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-[600]"
              style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
              <Award size={10} /> New PR — {prLabel}
            </span>
          )}
        </div>

        {/*
          Completion is what feeds volume, PR flags, summary and analytics.
          The 44px target sits alone at the right end of the row, away from
          delete — this is the most repeated tap on the screen.
        */}
        <button type="button"
          onClick={() => save({ completed: !set.completed })}
          disabled={saving}
          aria-pressed={done}
          aria-label={done ? 'Done' : 'Mark done'}
          className="-mr-1 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-60">
          <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full"
            style={{
              background: done ? 'var(--success-bg)' : 'transparent',
              border: `2px solid ${done ? 'var(--success-border)' : current ? 'var(--brand)' : 'var(--border-2)'}`,
              color: done ? 'var(--success-text)' : current ? 'var(--brand)' : 'var(--text-disabled)',
            }}>
            <Check size={15} strokeWidth={3} />
          </span>
        </button>
      </div>

      {/* Cardio actuals: only the fields this exercise's prescription
          vocabulary publishes, as large tiles two per row. */}
      {visibleCardioFields.length > 0 && (
        <div className={`grid ${visibleCardioFields.length === 1 && !showCardioRpe ? 'grid-cols-1' : 'grid-cols-2'} gap-2 ${isCardio ? 'mt-0.5' : 'mt-1'}`}>
          {visibleCardioFields.map((field) => (
            <label key={field.key} className={`${tileBase} grid min-h-[66px] grid-cols-[1fr_auto] items-end gap-x-1 px-3 pb-2 pt-2.5`}
              style={tileStyle}>
              <span className="col-span-2 self-start text-[10.5px] font-[600] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>{field.label}</span>
              <input type="text" inputMode="decimal" min={0} value={cardio[field.key] ?? ''} placeholder="—"
                onChange={(e) => setCardio((prev) => ({ ...prev, [field.key]: e.target.value }))}
                onBlur={(e) => saveCardio(field, e.target.value)}
                className="h-[34px] w-full min-w-0 bg-transparent font-[600] tabular-nums outline-none"
                style={{ fontSize: 22, color: valueColor }} />
              {field.unit === 'distance' && (
                <select aria-label={`Distance unit for ${field.label}`} value={distUnit}
                  onChange={(e) => saveDistanceUnit(e.target.value as WorkoutDistanceUnit)}
                  className="h-[34px] shrink-0 bg-transparent pr-0 text-[12.5px] font-[600] outline-none"
                  style={{ color: 'var(--text-secondary)' }}>
                  {DISTANCE_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              )}
              {field.unit === 'speed' && (
                <select aria-label={`Speed unit for ${field.label}`} value={speedUnit}
                  onChange={(e) => saveSpeedUnit(e.target.value as WorkoutSpeedUnit)}
                  className="h-[34px] shrink-0 bg-transparent pr-0 text-[12.5px] font-[600] outline-none"
                  style={{ color: 'var(--text-secondary)' }}>
                  {SPEED_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              )}
            </label>
          ))}
          {showCardioRpe && (
            <label className={`${tileBase} grid min-h-[66px] grid-cols-[1fr_auto] items-end px-3 pb-2 pt-2.5`} style={tileStyle}>
              <span className="col-span-2 self-start text-[10.5px] font-[600] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>RPE</span>
              <input type="text" inputMode="decimal" min={0} max={10} value={rpe} placeholder="—"
                onChange={(e) => setRpe(e.target.value)}
                onBlur={(e) => saveNum('rpe', e.target.value)}
                className="h-[34px] w-full min-w-0 bg-transparent font-[600] tabular-nums outline-none"
                style={{ fontSize: 22, color: valueColor }} />
            </label>
          )}
        </div>
      )}

      {!isCardio && (
        <div className="mt-0.5 space-y-2">
          <div className={`grid gap-2 ${shape.reps ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div className={`${tileBase} flex min-h-[66px] flex-col justify-between px-3 pb-2 pt-2.5`} style={tileStyle}>
              <span className="text-[10.5px] font-[600] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>{shape.loadLabel} (kg)</span>
              <span className="flex items-baseline gap-1">
                <input type="text" inputMode="decimal" value={weight}
                  aria-label={`${shape.loadLabel} (kg)`}
                  onChange={(e) => setWeight(e.target.value)}
                  onBlur={(e) => saveNum('weight_kg', e.target.value)}
                  className="h-[34px] w-full min-w-0 bg-transparent font-[600] tabular-nums outline-none"
                  style={{ fontSize: 22, color: valueColor }} />
                <span className="text-[12.5px] font-[500]" style={{ color: 'var(--text-muted)' }}>kg</span>
              </span>
            </div>
            {shape.reps && (
              <div className={`${tileBase} flex min-h-[66px] flex-col justify-between px-3 pb-2 pt-2.5`} style={tileStyle}>
                <span className="text-[10.5px] font-[600] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>Reps</span>
                <input type="text" inputMode="numeric" value={reps}
                  aria-label="Reps"
                  onChange={(e) => setReps(e.target.value)}
                  onBlur={(e) => saveNum('reps', e.target.value)}
                  className="h-[34px] w-full min-w-0 bg-transparent font-[600] tabular-nums outline-none"
                  style={{ fontSize: 22, color: valueColor }} />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className={`${tileBase} flex min-h-[54px] flex-col justify-between px-3 pb-2 pt-2`} style={tileStyle}>
              <span className="text-[10.5px] font-[600] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>RPE</span>
              <input type="text" inputMode="decimal" min={0} max={10} value={rpe} placeholder="—"
                aria-label="RPE"
                onChange={(e) => setRpe(e.target.value)}
                onBlur={(e) => saveNum('rpe', e.target.value)}
                className="h-[28px] w-full min-w-0 bg-transparent font-[600] tabular-nums outline-none"
                style={{ fontSize: 18, color: 'var(--text-primary)' }} />
            </div>
            <div className={`${tileBase} flex min-h-[54px] flex-col justify-between px-3 pb-2 pt-2`} style={tileStyle}>
              <span className="text-[10.5px] font-[600] uppercase tracking-[0.05em]" style={{ color: 'var(--text-muted)' }}>RIR</span>
              <input type="text" inputMode="numeric" min={0} max={10} value={rir} placeholder="—"
                aria-label="RIR"
                onChange={(e) => setRir(e.target.value)}
                onBlur={(e) => saveNum('rir', e.target.value)}
                className="h-[28px] w-full min-w-0 bg-transparent font-[600] tabular-nums outline-none"
                style={{ fontSize: 18, color: 'var(--text-primary)' }} />
            </div>
          </div>
        </div>
      )}

      <div className="mt-1 flex flex-wrap items-center gap-0.5">
        {!isCardio && (
          <>
            <button type="button" onClick={() => adjustWeight(-2.5)} aria-label="Decrease weight"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95"
              style={{ color: 'var(--text-muted)' }}>
              <Minus size={15} />
            </button>
            <button type="button" onClick={() => adjustWeight(2.5)} aria-label="Increase weight"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95"
              style={{ color: 'var(--text-muted)' }}>
              <Plus size={15} />
            </button>
            {shape.reps && (
              <>
                <button type="button" onClick={() => adjustReps(-1)} aria-label="Decrease reps"
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95"
                  style={{ color: 'var(--text-muted)' }}>
                  <Minus size={15} />
                </button>
                <button type="button" onClick={() => adjustReps(1)} aria-label="Increase reps"
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:scale-95"
                  style={{ color: 'var(--text-muted)' }}>
                  <Plus size={15} />
                </button>
              </>
            )}
          </>
        )}
        <button type="button" onClick={() => save({ set_type: set.set_type === 'warmup' ? 'working' : 'warmup' })}
          aria-pressed={set.set_type === 'warmup'}
          aria-label={`Set ${set.set_number} ${set.set_type === 'warmup' ? 'is a warm-up' : 'mark as warm-up'}`}
          className="flex h-[44px] shrink-0 items-center rounded-full px-3 text-[12px] font-[600] transition active:opacity-60"
          style={set.set_type === 'warmup'
            ? { background: 'var(--success-bg)', color: 'var(--success-text)' }
            : { color: 'var(--text-muted)' }}>
          {set.set_type === 'warmup' ? 'Warm-up ✓' : 'Warm-up'}
        </button>
        <button type="button" onClick={handleDelete} aria-label={`Delete set ${set.set_number}`}
          className="ml-auto flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full transition active:opacity-60">
          <X size={15} style={{ color: 'var(--text-disabled)' }} />
        </button>
      </div>
    </div>
  );
}
