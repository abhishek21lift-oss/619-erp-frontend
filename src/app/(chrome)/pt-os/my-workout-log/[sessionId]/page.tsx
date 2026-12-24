'use client';

// The trainer's own workout logger. Same workout_sessions / sets vocabulary
// as a client's log, but the row has no client: it is owned by the signed-in
// user (source = 'personal', migration 317), and every write goes through
// /api/pt-os/my-workout-log so a client surface never sees it.

import { use, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, ArrowLeft, Award, Check, Dumbbell, Loader2, Plus, Trash2,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, EmptyState, FormField, TextInput } from '@/components/ui';
import ExercisePicker from '@/components/pt-os/workout-log/ExercisePicker';
import SessionSummary from '@/components/pt-os/workout-log/SessionSummary';
import { api } from '@/lib/api';
import type { PersonalWorkoutSessionDetail, WorkoutSet } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';
import { inlineNumber } from '@/lib/forms/inline';
import { dbDay, fmtDate } from '@/lib/format';
import { kindFields, trackingKind, type TrackingKind } from '@/lib/training-tracking';

export default function MyWorkoutSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params);
  return <Guard><MyWorkoutSession sessionId={sessionId} /></Guard>;
}

function MyWorkoutSession({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [session, setSession] = useState<PersonalWorkoutSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [savingHeader, setSavingHeader] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Only the first load may blank the screen; reloads after a set edit swap
  // the totals in place so the page does not jump to the top mid-workout.
  const hasLoaded = useRef(false);
  const loadSession = useCallback(async () => {
    if (!hasLoaded.current) setLoading(true);
    setLoadError('');
    try {
      const res = await api.progress.myWorkoutLog.sessions.get(sessionId);
      setSession(res.data);
      hasLoaded.current = true;
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Could not load this workout.'));
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => { loadSession(); }, [loadSession]);

  const saveHeader = async (patch: Record<string, unknown>) => {
    if (!session || savingHeader) return false;
    if ('session_date' in patch && !String(patch.session_date ?? '').trim()) {
      toast.error('A workout needs a date.');
      await loadSession();
      return false;
    }
    setSavingHeader(true);
    try {
      const res = await api.progress.myWorkoutLog.sessions.update(session.id, patch);
      if (res?.data) setSession((prev) => (prev ? { ...prev, ...res.data } : prev));
      return true;
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not save. Your logged sets are safe.'));
      return false;
    } finally {
      setSavingHeader(false);
    }
  };

  const handleAddExercise = async (picked: { id: string; name: string }) => {
    try {
      await api.progress.myWorkoutLog.exercises.add(sessionId, {
        exercise_id: picked.id || null,
        exercise_name: picked.name,
      });
      await loadSession();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not add exercise.'));
    }
  };

  const handleRemoveExercise = async (exerciseId: string, name: string) => {
    if (!window.confirm(`Remove ${name} and all its logged sets?`)) return;
    try {
      await api.progress.myWorkoutLog.exercises.remove(exerciseId);
      await loadSession();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not remove exercise.'));
    }
  };

  const handleConfirmFinish = async (patch: { notes: string | null; duration_minutes: number | null }) => {
    if (!session) return;
    setSavingHeader(true);
    try {
      const res = await api.progress.myWorkoutLog.sessions.update(session.id, {
        ...patch,
        status: 'completed',
      });
      if (res?.data) setSession((prev) => (prev ? { ...prev, ...res.data } : prev));
      setSummaryOpen(false);
      toast.success('Workout completed.');
      router.push('/pt-os/my-workout-log');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not finish this workout. Your logged sets are safe.'));
    } finally {
      setSavingHeader(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!session || deleting) return;
    if (!window.confirm('Delete this workout and every set logged in it? This cannot be undone.')) return;
    setDeleting(true);
    try {
      await api.progress.myWorkoutLog.sessions.delete(session.id);
      toast.success('Workout deleted.');
      router.push('/pt-os/my-workout-log');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not delete this workout.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 size={26} className="animate-spin" style={{ color: 'var(--brand)' }} />
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <AlertCircle size={30} style={{ color: 'var(--danger-text)', margin: '0 auto 10px' }} />
        <p className="text-[13.5px] font-[600]" style={{ color: 'var(--text-secondary)' }}>
          {loadError || 'Workout not found.'}
        </p>
        <Button variant="outline" className="mt-4" onClick={loadSession}>Retry</Button>
      </div>
    );
  }

  const s = session.summary;
  const completed = session.status === 'completed';

  return (
    <div className="pt-1 pb-32">
      <div className="mx-auto max-w-3xl space-y-3.5 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => router.push('/pt-os/my-workout-log')}
          className="flex items-center gap-1.5 text-[12.5px] font-[650]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ArrowLeft size={15} /> My Workouts
        </button>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display truncate text-[22px] font-[800] leading-tight" style={{ color: 'var(--text-primary)', letterSpacing: '-0.022em' }}>
              {session.program_name || 'My Workout'}
            </h1>
            <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              {fmtDate(session.session_date)} · Personal log
            </p>
          </div>
          <span
            className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-[750]"
            style={completed
              ? { background: 'var(--success-bg)', color: 'var(--success-text)' }
              : { background: 'var(--warning-bg)', color: 'var(--warning-text)' }}
          >
            {completed ? 'Completed' : 'In Progress'}
          </span>
        </div>

        <section
          className="grid gap-3 rounded-[18px] p-4 sm:grid-cols-3"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
        >
          <FormField label="Date">
            <TextInput
              type="date"
              value={dbDay(session.session_date)}
              onChange={(e) => setSession((prev) => (prev ? { ...prev, session_date: e.target.value } : prev))}
              onBlur={(e) => saveHeader({ session_date: e.target.value })}
            />
          </FormField>
          <FormField label="Workout name">
            <TextInput
              value={session.program_name ?? ''}
              placeholder="e.g. Push day"
              onChange={(e) => setSession((prev) => (prev ? { ...prev, program_name: e.target.value } : prev))}
              onBlur={(e) => saveHeader({ program_name: e.target.value.trim() || null })}
            />
          </FormField>
          <FormField label="Day">
            <TextInput
              value={session.workout_day ?? ''}
              placeholder="e.g. Monday"
              onChange={(e) => setSession((prev) => (prev ? { ...prev, workout_day: e.target.value } : prev))}
              onBlur={(e) => saveHeader({ workout_day: e.target.value.trim() || null })}
            />
          </FormField>
        </section>

        <div
          className="grid grid-cols-4 gap-2 rounded-[16px] px-3 py-2.5 text-center"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
        >
          {[
            { label: 'Sets', value: s.total_sets },
            { label: 'Reps', value: s.total_reps },
            { label: 'Volume', value: `${Math.round(s.total_volume)} kg` },
            { label: 'Avg RPE', value: s.avg_rpe ?? '—' },
          ].map((item) => (
            <div key={item.label}>
              <p className="text-[13px] font-[800]" style={{ color: 'var(--text-primary)' }}>{item.value}</p>
              <p className="text-[11px] font-[650] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>{item.label}</p>
            </div>
          ))}
        </div>

        {session.exercises.length === 0 ? (
          <EmptyState
            icon={<Dumbbell size={20} />}
            title="No exercises yet"
            description="Add an exercise, then log each set as you go."
            action={<Button onClick={() => setPickerOpen(true)} iconLeft={<Plus size={15} />}>Add Exercise</Button>}
          />
        ) : (
          <>
            <div className="space-y-3">
              {session.exercises.map((exercise) => (
                <ExerciseBlock
                  key={exercise.id}
                  exercise={exercise}
                  onChanged={loadSession}
                  onRemove={() => handleRemoveExercise(exercise.id, exercise.exercise_name)}
                />
              ))}
            </div>
            <Button variant="outline" className="h-[44px] w-full" onClick={() => setPickerOpen(true)} iconLeft={<Plus size={15} />}>
              Add Exercise
            </Button>
          </>
        )}

        <div className="space-y-2 pt-1">
          {!completed && (
            <Button className="h-[48px] w-full" onClick={() => setSummaryOpen(true)} iconLeft={<Check size={16} />}>
              Finish Workout
            </Button>
          )}
          <Button
            variant="outline"
            className="h-[44px] w-full"
            onClick={handleDeleteSession}
            loading={deleting}
            iconLeft={<Trash2 size={15} />}
          >
            Delete Workout
          </Button>
        </div>
      </div>

      <SessionSummary
        session={session}
        open={summaryOpen}
        onCancel={() => setSummaryOpen(false)}
        onFinish={handleConfirmFinish}
      />
      <ExercisePicker open={pickerOpen} onClose={() => setPickerOpen(false)} onSelect={handleAddExercise} allowCustom />
    </div>
  );
}

function ExerciseBlock({
  exercise,
  onChanged,
  onRemove,
}: {
  exercise: PersonalWorkoutSessionDetail['exercises'][number];
  onChanged: () => Promise<void>;
  onRemove: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const kind = trackingKind(exercise.prescription_mode_primary, exercise.exercise_type);
  const nextSetNumber = Math.max(0, ...exercise.sets.map((s) => s.set_number)) + 1;

  const handleAddSet = async () => {
    setBusy(true);
    try {
      await api.progress.myWorkoutLog.sets.add(exercise.id, {
        set_number: nextSetNumber,
        completed: false,
      });
      await onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not add set.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="rounded-[18px] p-4"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]" style={{ background: 'var(--bg-subtle)' }}>
            <Dumbbell size={14} style={{ color: 'var(--text-muted)' }} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>
              {exercise.exercise_name}
            </p>
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {exercise.sets.length} set{exercise.sets.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${exercise.exercise_name}`}
          className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[12px] transition hover:bg-red-50"
        >
          <Trash2 size={15} style={{ color: 'var(--text-muted)' }} />
        </button>
      </div>

      {exercise.sets.length > 0 && (
        <div className="space-y-2.5">
          {exercise.sets.map((set) => (
            <SetRow key={set.id} set={set} kind={kind} onChanged={onChanged} />
          ))}
        </div>
      )}

      <Button
        variant="outline"
        className="mt-3 h-[44px] w-full"
        onClick={handleAddSet}
        loading={busy}
        iconLeft={<Plus size={15} />}
      >
        Add Set
      </Button>
    </section>
  );
}

function SetRow({
  set,
  kind,
  onChanged,
}: {
  set: WorkoutSet;
  kind: TrackingKind;
  onChanged: () => Promise<void>;
}) {
  const { toast } = useToast();
  const shape = kindFields(kind);
  const [weight, setWeight] = useState(set.weight_kg != null ? String(set.weight_kg) : '');
  const [reps, setReps] = useState(set.reps != null ? String(set.reps) : '');
  const [rpe, setRpe] = useState(set.rpe != null ? String(set.rpe) : '');
  const [duration, setDuration] = useState(
    set.duration_seconds == null
      ? ''
      : shape.durationUnit === 'minutes'
        ? String(Math.round((set.duration_seconds / 60) * 10) / 10)
        : String(set.duration_seconds),
  );
  const [distance, setDistance] = useState(set.distance != null ? String(set.distance) : '');
  const [saving, setSaving] = useState(false);

  const save = async (patch: Record<string, unknown>) => {
    setSaving(true);
    try {
      await api.progress.myWorkoutLog.sets.update(set.id, patch);
      await onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not save set.'));
    } finally {
      setSaving(false);
    }
  };

  const saveNumber = (key: string, raw: string) => {
    const v = inlineNumber(raw);
    if (v === undefined) return;
    save({ [key]: v });
  };

  const saveDuration = (raw: string) => {
    const v = inlineNumber(raw);
    if (v === undefined) return;
    const seconds = v == null ? null : shape.durationUnit === 'minutes' ? Math.round(v * 60) : v;
    save({ duration_seconds: seconds });
  };

  const saveDistance = (raw: string) => {
    const v = inlineNumber(raw);
    if (v === undefined) return;
    save({
      distance: v,
      distance_unit: v == null ? null : set.distance_unit ?? (kind === 'carry' ? 'm' : 'km'),
    });
  };

  const handleDelete = async () => {
    try {
      await api.progress.myWorkoutLog.sets.delete(set.id);
      await onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not delete set.'));
    }
  };

  const isPr = set.is_pr_weight || set.is_pr_reps || set.is_pr_volume;

  return (
    <div
      className="rounded-[16px] p-3"
      style={{
        background: isPr ? 'var(--warning-bg)' : 'var(--bg-subtle)',
        border: isPr ? '1.5px solid var(--warning-border)' : '1px solid var(--border)',
      }}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-[800]"
            style={{ background: 'var(--text-primary)', color: 'var(--bg-card)' }}
          >
            {set.set_number}
          </span>
          {isPr && (
            <span
              className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-[800]"
              style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}
            >
              <Award size={10} /> PR
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => save({ completed: !set.completed })}
            disabled={saving}
            aria-pressed={set.completed}
            aria-label={`Set ${set.set_number} done`}
            className="flex h-[40px] items-center gap-1.5 rounded-[12px] px-3 text-[12px] font-[750] transition disabled:opacity-60"
            style={set.completed
              ? { background: 'var(--success-bg)', color: 'var(--success-text)', border: '1.5px solid var(--success-border)' }
              : { background: 'var(--bg-card)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
          >
            {set.completed && <Check size={13} strokeWidth={3} />}
            {set.completed ? 'Done' : 'Mark done'}
          </button>
          <button
            type="button"
            onClick={handleDelete}
            aria-label={`Delete set ${set.set_number}`}
            className="flex h-[40px] w-[40px] items-center justify-center rounded-[12px] transition hover:bg-red-50"
          >
            <Trash2 size={15} style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {shape.load !== 'none' && (
          <FormField label={`${shape.loadLabel} (kg)`}>
            <TextInput
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              onBlur={(e) => saveNumber('weight_kg', e.target.value)}
            />
          </FormField>
        )}
        {shape.reps && (
          <FormField label="Reps">
            <TextInput
              inputMode="numeric"
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              onBlur={(e) => saveNumber('reps', e.target.value)}
            />
          </FormField>
        )}
        {shape.duration && (
          <FormField label={shape.durationUnit === 'minutes' ? 'Duration (min)' : 'Duration (s)'}>
            <TextInput
              inputMode="decimal"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              onBlur={(e) => saveDuration(e.target.value)}
            />
          </FormField>
        )}
        {shape.distance && (
          <FormField label="Distance">
            <TextInput
              inputMode="decimal"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
              onBlur={(e) => saveDistance(e.target.value)}
            />
          </FormField>
        )}
        <FormField label="RPE">
          <TextInput
            inputMode="decimal"
            value={rpe}
            onChange={(e) => setRpe(e.target.value)}
            onBlur={(e) => saveNumber('rpe', e.target.value)}
          />
        </FormField>
      </div>
    </div>
  );
}
