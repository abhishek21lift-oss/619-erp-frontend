'use client';

// The trainer's own workout log — no client record, no client picker.
// Sessions live in workout_sessions with source = 'personal', owned by the
// signed-in user (migration 317). Starting a workout resumes the one open
// session if there is one, so the button is safe to tap twice.

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Dumbbell, Loader2, Play, Plus, Trash2 } from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, EmptyState, PageActions, PageContainer, PageHero } from '@/components/ui';
import { api } from '@/lib/api';
import type { PersonalWorkoutSession } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';
import { fmtDate } from '@/lib/format';

export default function MyWorkoutLogPage() {
  return <Guard><MyWorkoutLog /></Guard>;
}

function MyWorkoutLog() {
  const router = useRouter();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<PersonalWorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [starting, setStarting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.progress.myWorkoutLog.sessions.list();
      setSessions(Array.isArray(res?.data) ? res.data : []);
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Could not load your workouts.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const res = await api.progress.myWorkoutLog.sessions.start();
      if (res.resumed) toast.info('Resumed your open workout.');
      router.push(`/pt-os/my-workout-log/${res.data.id}`);
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not start a workout.'));
      setStarting(false);
    }
  };

  const handleDelete = async (session: PersonalWorkoutSession) => {
    if (deletingId) return;
    if (!window.confirm(`Delete the workout from ${fmtDate(session.session_date)} and all its sets? This cannot be undone.`)) return;
    setDeletingId(session.id);
    try {
      await api.progress.myWorkoutLog.sessions.delete(session.id);
      setSessions((prev) => prev.filter((row) => row.id !== session.id));
      toast.success('Workout deleted.');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not delete this workout.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <PageContainer>
      <PageHero
          compact
          icon={<Dumbbell size={20} />}
          title="My Workouts"
          subtitle="Your own training log — no client record."
        />
        <PageActions>
          <Button onClick={handleStart} loading={starting} iconLeft={<Play size={15} />}>
            Start Workout
          </Button>
          <Button variant="outline" onClick={() => router.push('/pt-os/workout-plans/new')} iconLeft={<Plus size={15} />}>
            Design a Plan
          </Button>
        </PageActions>

        {loading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 size={24} className="animate-spin" style={{ color: 'var(--brand)' }} />
          </div>
        ) : loadError ? (
          <div className="rounded-[18px] px-5 py-8 text-center" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <AlertCircle size={24} style={{ color: 'var(--danger-text)', margin: '0 auto 8px' }} />
            <p className="text-[13px] font-[600]" style={{ color: 'var(--text-secondary)' }}>{loadError}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={load}>Retry</Button>
          </div>
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={<Dumbbell size={20} />}
            title="No workouts logged yet"
            description="Log your own training — add exercises and sets, then finish when you're done."
            action={<Button onClick={handleStart} loading={starting} iconLeft={<Play size={15} />}>Start Workout</Button>}
          />
        ) : (
          <div className="space-y-2.5">
            {sessions.map((session) => {
              const done = session.status === 'completed';
              const exercises = session.exercise_count ?? 0;
              const sets = session.completed_set_count ?? 0;
              return (
                <div
                  key={session.id}
                  className="rounded-[18px] px-4 py-3.5"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => router.push(`/pt-os/my-workout-log/${session.id}`)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[13.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>
                        {session.program_name || 'Workout'}
                        {session.workout_day ? ` · ${session.workout_day}` : ''}
                      </p>
                      <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        {fmtDate(session.session_date)} · {exercises} exercise{exercises === 1 ? '' : 's'} · {sets} set{sets === 1 ? '' : 's'}
                        {session.volume ? ` · ${Math.round(Number(session.volume))} kg` : ''}
                      </p>
                    </button>
                    <span
                      className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-[750]"
                      style={done
                        ? { background: 'var(--success-bg)', color: 'var(--success-text)' }
                        : { background: 'var(--warning-bg)', color: 'var(--warning-text)' }}
                    >
                      {done ? 'Completed' : 'In Progress'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(session)}
                      disabled={deletingId === session.id}
                      aria-label={`Delete workout from ${fmtDate(session.session_date)}`}
                      className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[12px] transition hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 size={15} style={{ color: 'var(--danger-text)' }} />
                    </button>
                  </div>
                  {session.notes && (
                    <p className="mt-2 line-clamp-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      {session.notes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </PageContainer>
  );
}
