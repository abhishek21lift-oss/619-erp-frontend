// Trainer self-workout log: the list page and the personal logger.
//
// Pins the two paths that distinguish a personal session from a client log:
// starting resumes/navigates through /api/pt-os/my-workout-log (no client
// picker), and logging edits the row's own sets via the myWorkoutLog
// namespace — including converting cardio duration minutes to seconds and
// carrying the distance unit — then finishes with notes + duration.

import { Suspense } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const push = vi.fn();
const list = vi.fn();
const start = vi.fn();
const get = vi.fn();
const update = vi.fn();
const removeSession = vi.fn();
const addExercise = vi.fn();
const removeExercise = vi.fn();
const addSet = vi.fn();
const updateSet = vi.fn();
const removeSet = vi.fn();
const toast = vi.hoisted(() => ({
  success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/components/Guard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/pt-os/workout-log/ExercisePicker', () => ({
  default: () => null,
}));
vi.mock('@/lib/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/lib/api', () => ({
  api: {
    progress: {
      myWorkoutLog: {
        sessions: {
          list: (...a: unknown[]) => list(...a),
          start: (...a: unknown[]) => start(...a),
          get: (...a: unknown[]) => get(...a),
          update: (...a: unknown[]) => update(...a),
          delete: (...a: unknown[]) => removeSession(...a),
        },
        exercises: {
          add: (...a: unknown[]) => addExercise(...a),
          remove: (...a: unknown[]) => removeExercise(...a),
        },
        sets: {
          add: (...a: unknown[]) => addSet(...a),
          update: (...a: unknown[]) => updateSet(...a),
          delete: (...a: unknown[]) => removeSet(...a),
        },
      },
    },
  },
}));

import MyWorkoutLogPage from '@/app/(chrome)/pt-os/my-workout-log/page';
import MyWorkoutSessionPage from '@/app/(chrome)/pt-os/my-workout-log/[sessionId]/page';

const sessionRow = {
  id: 's1',
  owner_user_id: 'u1',
  session_date: '2026-12-24',
  program_name: 'Push day',
  workout_day: 'Monday',
  notes: null,
  duration_minutes: null,
  status: 'in_progress',
  source: 'personal',
  created_at: '2026-12-24T10:00:00.000Z',
  updated_at: '2026-12-24T10:00:00.000Z',
  exercise_count: 2,
  completed_set_count: 5,
  volume: 1200,
};

const emptySummary = {
  total_sets: 0, total_reps: 0, total_volume: 0,
  exercises_completed: 0, exercises_total: 1, avg_rpe: null,
  planned_sets: 1, completion_pct: 0, prs: 0,
};

function strengthDetail() {
  return {
    ...sessionRow,
    exercises: [{
      id: 'ex1', session_id: 's1', exercise_id: 'lib1', exercise_name: 'Bench Press',
      sort_order: 0, notes: null, exercise_type: 'Strength',
      prescription_mode_primary: 'WEIGHT_REPS', prescription_mode_allowed: ['WEIGHT_REPS'],
      created_at: '2026-12-24T10:00:00.000Z',
      sets: [{
        id: 'set1', session_exercise_id: 'ex1', set_number: 1,
        weight_kg: 60, reps: 10, rpe: null, rir: null, completed: false,
        is_pr_weight: false, is_pr_reps: false, is_pr_volume: false,
        created_at: '2026-12-24T10:00:00.000Z', updated_at: '2026-12-24T10:00:00.000Z',
      }],
    }],
    summary: emptySummary,
  };
}

function cardioDetail() {
  return {
    ...sessionRow,
    exercises: [{
      id: 'ex2', session_id: 's1', exercise_id: 'lib2', exercise_name: 'Treadmill Run',
      sort_order: 0, notes: null, exercise_type: 'Cardio',
      prescription_mode_primary: 'TIME_DISTANCE', prescription_mode_allowed: ['TIME', 'DISTANCE', 'RPE'],
      created_at: '2026-12-24T10:00:00.000Z',
      sets: [{
        id: 'set2', session_exercise_id: 'ex2', set_number: 1,
        weight_kg: null, reps: null, rpe: null, rir: null, completed: false,
        duration_seconds: 1800, distance: 5, distance_unit: 'km',
        average_speed: null, speed_unit: null,
        is_pr_weight: false, is_pr_reps: false, is_pr_volume: false,
        created_at: '2026-12-24T10:00:00.000Z', updated_at: '2026-12-24T10:00:00.000Z',
      }],
    }],
    summary: emptySummary,
  };
}

function settled<T>(value: T) {
  return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

beforeEach(() => {
  push.mockReset();
  list.mockReset();
  start.mockReset();
  get.mockReset();
  update.mockReset();
  removeSession.mockReset();
  addExercise.mockReset();
  removeExercise.mockReset();
  addSet.mockReset();
  updateSet.mockReset();
  removeSet.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  toast.info.mockReset();
  update.mockResolvedValue({ data: {} });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

describe('MyWorkouts list page', () => {
  it('lists personal sessions and starts (or resumes) one from the API', async () => {
    list.mockResolvedValue({ data: [sessionRow] });
    start.mockResolvedValue({ data: { ...sessionRow, id: 's9' }, resumed: false });

    render(<MyWorkoutLogPage />);
    await waitFor(() => expect(screen.getByText(/Push day/)).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Start Workout/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pt-os/my-workout-log/s9'));
    expect(start).toHaveBeenCalledWith();
  });

  it('tells the trainer when the open session was resumed', async () => {
    list.mockResolvedValue({ data: [] });
    start.mockResolvedValue({ data: sessionRow, resumed: true });

    render(<MyWorkoutLogPage />);
    await waitFor(() => expect(screen.getByText('No workouts logged yet')).toBeTruthy());
    // EmptyState and PageActions both offer the action.
    fireEvent.click(screen.getAllByRole('button', { name: /Start Workout/i })[0]);

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Resumed your open workout.'));
    expect(push).toHaveBeenCalledWith('/pt-os/my-workout-log/s1');
  });

  it('links to the unassigned workout-plan builder', async () => {
    list.mockResolvedValue({ data: [] });
    render(<MyWorkoutLogPage />);
    await waitFor(() => expect(screen.getByText('No workouts logged yet')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Design a Plan/i }));
    expect(push).toHaveBeenCalledWith('/pt-os/workout-plans/new');
  });

  it('deletes a session after confirmation and removes it from the list', async () => {
    list.mockResolvedValue({ data: [sessionRow] });
    removeSession.mockResolvedValue({ message: 'Session deleted' });

    render(<MyWorkoutLogPage />);
    await waitFor(() => expect(screen.getByText(/Push day/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Delete workout/ }));

    await waitFor(() => expect(removeSession).toHaveBeenCalledWith('s1'));
    await waitFor(() => expect(screen.queryByText(/Push day/)).toBeNull());
  });
});

describe('MyWorkoutSession logger', () => {
  it('renders a personal session and saves weight and completion on its own set', async () => {
    get.mockResolvedValue({ data: strengthDetail() });
    updateSet.mockResolvedValue({ data: {} });

    render(
      <Suspense fallback={<div />}>
        <MyWorkoutSessionPage params={settled({ sessionId: 's1' }) as never} />
      </Suspense>,
    );
    await waitFor(() => expect(screen.getByText('Bench Press')).toBeTruthy());

    const weight = screen.getByLabelText('Weight (kg)');
    fireEvent.change(weight, { target: { value: '62.5' } });
    fireEvent.blur(weight);
    await waitFor(() => expect(updateSet).toHaveBeenCalledWith('set1', { weight_kg: 62.5 }));

    fireEvent.click(screen.getByRole('button', { name: 'Set 1 done' }));
    await waitFor(() => expect(updateSet).toHaveBeenCalledWith('set1', { completed: true }));
    expect(get).toHaveBeenCalledWith('s1');
  });

  it('adds a set with the next number and removes an exercise', async () => {
    get.mockResolvedValue({ data: strengthDetail() });
    addSet.mockResolvedValue({ data: {} });
    removeExercise.mockResolvedValue({ message: 'Exercise removed' });

    render(
      <Suspense fallback={<div />}>
        <MyWorkoutSessionPage params={settled({ sessionId: 's1' }) as never} />
      </Suspense>,
    );
    await waitFor(() => expect(screen.getByText('Bench Press')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Add Set/i }));
    await waitFor(() => expect(addSet).toHaveBeenCalledWith('ex1', { set_number: 2, completed: false }));

    fireEvent.click(screen.getByRole('button', { name: /Remove Bench Press/ }));
    await waitFor(() => expect(removeExercise).toHaveBeenCalledWith('ex1'));
  });

  it('shows cardio fields, not reps, and converts duration minutes to seconds', async () => {
    get.mockResolvedValue({ data: cardioDetail() });

    render(
      <Suspense fallback={<div />}>
        <MyWorkoutSessionPage params={settled({ sessionId: 's1' }) as never} />
      </Suspense>,
    );
    await waitFor(() => expect(screen.getByText('Treadmill Run')).toBeTruthy());

    expect(screen.queryByLabelText('Reps')).toBeNull();
    const duration = screen.getByLabelText('Duration (min)');
    fireEvent.change(duration, { target: { value: '32.5' } });
    fireEvent.blur(duration);
    await waitFor(() => expect(updateSet).toHaveBeenCalledWith('set2', { duration_seconds: 1950 }));

    const distance = screen.getByLabelText('Distance');
    fireEvent.change(distance, { target: { value: '6' } });
    fireEvent.blur(distance);
    await waitFor(() => expect(updateSet).toHaveBeenCalledWith('set2', { distance: 6, distance_unit: 'km' }));
  });

  it('finishes from the summary with notes and duration, then returns to the list', async () => {
    get.mockResolvedValue({ data: strengthDetail() });
    update.mockResolvedValue({ data: { ...sessionRow, status: 'completed' } });

    render(
      <Suspense fallback={<div />}>
        <MyWorkoutSessionPage params={settled({ sessionId: 's1' }) as never} />
      </Suspense>,
    );
    await waitFor(() => expect(screen.getByText('Bench Press')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Finish Workout/i }));
    await waitFor(() => expect(screen.getByText('Workout done')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Duration (minutes)'), { target: { value: '45' } });
    fireEvent.change(screen.getByLabelText('How did it go?'), { target: { value: 'Felt strong' } });
    fireEvent.click(screen.getByRole('button', { name: /Save and finish/i }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('s1', {
      notes: 'Felt strong',
      duration_minutes: 45,
      status: 'completed',
    }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pt-os/my-workout-log'));
  });

  it('deletes the personal session and returns to the list', async () => {
    get.mockResolvedValue({ data: strengthDetail() });
    removeSession.mockResolvedValue({ message: 'Session deleted' });

    render(
      <Suspense fallback={<div />}>
        <MyWorkoutSessionPage params={settled({ sessionId: 's1' }) as never} />
      </Suspense>,
    );
    await waitFor(() => expect(screen.getByText('Bench Press')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Delete Workout/i }));
    await waitFor(() => expect(removeSession).toHaveBeenCalledWith('s1'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pt-os/my-workout-log'));
  });

  it('does not create a session or push when the session cannot be loaded', async () => {
    get.mockRejectedValue(new Error('not found'));

    render(
      <Suspense fallback={<div />}>
        <MyWorkoutSessionPage params={settled({ sessionId: 'missing' }) as never} />
      </Suspense>,
    );
    await waitFor(() => expect(screen.getByText('Retry')).toBeTruthy());
    expect(push).not.toHaveBeenCalled();
  });
});
