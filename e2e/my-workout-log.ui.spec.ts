import { test, expect } from '@playwright/test';
import { apiDelete, apiGet, apiToken, gotoApp } from './helpers/session';

/**
 * Journey — the studio owner logs their own workout.
 *
 * This is the trainer's personal write path: no client record, owned by the
 * signed-in user (`source = 'personal'`, migration 317). The form's header
 * edits, custom exercise, set fields and finish sheet must all reach the
 * personal endpoints and persist against the trainer's own row.
 */

type PersonalSession = {
  id: string;
  program_name: string | null;
  status: string;
  notes: string | null;
  duration_minutes: number | null;
  completed_at: string | null;
};

type PersonalSessionDetail = PersonalSession & {
  exercises: {
    id: string;
    exercise_name: string;
    sets: {
      id: string;
      set_number: number;
      weight_kg: number | null;
      reps: number | null;
      rpe: number | null;
      completed: boolean;
    }[];
  }[];
  summary: {
    total_sets: number;
    total_reps: number;
    total_volume: number;
    exercises_completed: number;
    exercises_total: number;
    completion_pct: number | null;
  };
};

const RUN = Date.now().toString(36).toUpperCase();
const PROGRAM = `E2E Personal ${RUN}`;
const EXERCISE = `E2E Personal Press ${RUN}`;

test.describe('Trainer — personal workout log', () => {
  test.setTimeout(120_000);
  let token: string;
  let createdId = '';

  const list = () =>
    apiGet<{ data: PersonalSession[] }>('/api/pt-os/my-workout-log/sessions', token).then((r) => r.data);
  const detail = (id: string) =>
    apiGet<{ data: PersonalSessionDetail }>(`/api/pt-os/my-workout-log/sessions/${id}`, token).then((r) => r.data);

  async function clearPersonalSessions() {
    for (const s of await list()) await apiDelete(`/api/pt-os/my-workout-log/sessions/${s.id}`, token);
  }

  test.beforeAll(async () => {
    token = await apiToken();
    // A failed earlier run could have left an open personal session, and
    // starting again would resume it instead of creating a fresh row.
    await clearPersonalSessions();
  });

  test.afterAll(async () => {
    if (createdId) await apiDelete(`/api/pt-os/my-workout-log/sessions/${createdId}`, token);
  });

  test('start, log a set, and finish reaches the database', async ({ page }) => {
    await gotoApp(page, '/pt-os/my-workout-log');
    await expect(page.getByRole('heading', { name: 'My Workouts' })).toBeVisible({ timeout: 25_000 });

    await page.getByRole('button', { name: 'Start Workout' }).first().click();
    await page.waitForURL(/\/pt-os\/my-workout-log\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    createdId = new URL(page.url()).pathname.split('/').pop()!;

    const name = page.getByLabel('Workout name');
    await expect(name).toBeVisible({ timeout: 20_000 });
    await name.fill(PROGRAM);
    await name.blur();
    await expect.poll(async () => (await detail(createdId)).program_name, { timeout: 15_000 }).toBe(PROGRAM);

    await page.getByRole('button', { name: 'Add Exercise' }).click();
    const picker = page.getByRole('dialog', { name: 'Add Exercise' });
    await expect(picker).toBeVisible();
    await picker.getByLabel('Search exercises').fill(EXERCISE);
    await picker.getByTestId('custom-exercise').click();
    await expect(picker).toBeHidden({ timeout: 10_000 });
    await expect(page.getByText(EXERCISE)).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Add Set' }).click();
    const weight = page.getByLabel('Weight (kg)');
    await expect(weight).toBeVisible({ timeout: 15_000 });
    await weight.fill('62.5');
    await weight.blur();
    await page.getByLabel('Reps').fill('8');
    await page.getByLabel('Reps').blur();
    await page.getByLabel('RPE').fill('8');
    await page.getByLabel('RPE').blur();
    await expect.poll(async () => (await detail(createdId)).exercises[0]?.sets[0], { timeout: 15_000 })
      .toMatchObject({ weight_kg: 62.5, reps: 8, rpe: 8 });

    await page.getByRole('button', { name: 'Set 1 done' }).click();
    await expect.poll(async () => (await detail(createdId)).exercises[0]?.sets[0]?.completed, { timeout: 15_000 })
      .toBe(true);

    await page.getByRole('button', { name: 'Finish Workout' }).click();
    const summary = page.getByRole('dialog', { name: 'Workout summary' });
    await expect(summary).toBeVisible();
    await summary.getByLabel('Duration (minutes)').fill('35');
    await summary.getByLabel('How did it go?').fill('E2E personal note');
    await summary.getByRole('button', { name: 'Save and finish' }).click();

    await page.waitForURL((url) => url.pathname === '/pt-os/my-workout-log', { timeout: 20_000 });
    await expect(page.getByRole('button', { name: new RegExp(PROGRAM) })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();

    const saved = await detail(createdId);
    expect(saved).toMatchObject({
      program_name: PROGRAM,
      status: 'completed',
      notes: 'E2E personal note',
      duration_minutes: 35,
    });
    expect(saved.completed_at).not.toBeNull();
    expect(saved.exercises).toHaveLength(1);
    expect(saved.exercises[0].exercise_name).toBe(EXERCISE);
    expect(saved.exercises[0].sets[0]).toMatchObject({ weight_kg: 62.5, reps: 8, rpe: 8, completed: true });
    expect(saved.summary).toMatchObject({
      total_sets: 1,
      total_reps: 8,
      total_volume: 500,
      exercises_completed: 1,
      exercises_total: 1,
      completion_pct: 100,
    });
  });
});
