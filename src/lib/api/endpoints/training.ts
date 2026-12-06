// API endpoints: workouts, exercises, diet.
//
// Lifted verbatim from the single `api` object in the 4,185-line api.ts.
// Method names, URLs and request shapes are unchanged; index.ts composes these
// back into the same `api` object every consumer already imports.

import { http } from '../../http';
import { buildQs } from '../qs';
import type {
  AiDietPlan, BlockPhase, DietAssignment, DietTemplate, ExerciseListResult, ExerciseMeta, ExerciseVersion,
  LibraryExercise, Meal, FoodRef, NutritionLog, ProgressionType, SavedFromGeneration,
  WorkoutAssignment, WorkoutAssignmentDetail, WorkoutExerciseInput, WorkoutPlan,
  WorkoutPlanExercise, WorkoutPlanVersion,
} from '../types';

// ── Workout Plans / Assignments ────────────────────────────────────
export const workouts = {
  plans: {
    list: (params?: Record<string, string | number>) =>
      http<WorkoutPlan[]>(`/api/workouts/plans${buildQs(params)}`),
    /**
     * One plan.
     *
     * `week` asks for that week's PRESCRIPTION rather than the stored week-1
     * rows: a plan stores one week and derives the rest from its progression
     * rule, so week 6 has no rows of its own unless a trainer wrote a deload
     * by hand. Resolving it server-side is deliberate — the client's workout
     * log resolves the same way, and two implementations of the arithmetic
     * would eventually disagree about what week 6 says.
     */
    detail: (id: string, params?: { week?: number }) =>
      http<WorkoutPlan>(`/api/workouts/plans/${id}${buildQs(params)}`),
    create: (data: {
      name: string; description?: string; goal?: string; difficulty?: string;
      duration_weeks?: number; sessions_per_week?: number; is_template?: boolean;
      warmup_protocol?: unknown; mobility_protocol?: unknown; cooldown_protocol?: unknown;
      /** Powerlifting block metadata (migration 260). */
      periodization_model?: 'linear' | 'powerlifting_block';
      split_name?: string;
      block_phases?: BlockPhase[];
      deload_every_weeks?: number;
      deload_intensity_pct?: number;
      exercises?: Array<WorkoutExerciseInput & { week_number?: number }>;
    }) =>
      http<{ message: string; plan: WorkoutPlan }>('/api/workouts/plans', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: {
      name?: string; description?: string; goal?: string; difficulty?: string;
      duration_weeks?: number; sessions_per_week?: number;
      /**
       * The progression rule. Sending `progression_type` is what makes the
       * amount writable at all — the server keeps the stored amount when the
       * type is absent, so a rename cannot silently clear the rule, and
       * sending the type with a null amount really does clear it.
       */
      progression_type?: ProgressionType;
      progression_amount?: number | null;
      progression_every_weeks?: number;
      /**
       * Automatic deloads. Sending the field is what makes it writable, so
       * `null` really turns the deload off — a rename cannot.
       */
      deload_every_weeks?: number | null;
      deload_intensity_pct?: number | null;
      /** Session protocols, as an array of lines or a structured object. */
      warmup_protocol?: unknown;
      mobility_protocol?: unknown;
      cooldown_protocol?: unknown;
      exercises?: Array<{ exercise_id: string; day_of_week: number; sort_order?: number; sets?: number; reps?: number; rest_seconds?: number; notes?: string }>;
    }) =>
      http<{ message: string; plan: WorkoutPlan }>(`/api/workouts/plans/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    /**
     * Save an AI proposal as a real programme.
     *
     * Sends the generation id, NOT the plan. The server reads the proposal
     * back from its own ledger, so what is saved is exactly what was
     * generated, screened and audited — a body carrying the plan would let a
     * caller file anything as an accepted AI proposal, including exercises the
     * safety screen excluded.
     *
     * A 201 may still report `unresolved` exercises: those are names the
     * library does not hold, which cannot be stored at all, and about one
     * generated name in eight is one. That is information for the trainer, not
     * a failure.
     */
    saveFromGeneration: (data: { generation_id: string; name?: string; assign?: boolean }) =>
      http<SavedFromGeneration>('/api/workouts/plans/from-generation', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    /**
     * Copy a plan into a new, unassigned programme.
     *
     * Reuse without coupling: assigning the SAME plan to two clients means an
     * edit for one changes the other, which is not what a trainer means by
     * "run this block again". The copy carries every stored field, including
     * the protocol blocks and powerlifting metadata.
     */
    duplicate: (id: string, data?: { name?: string }) =>
      http<{ message: string; plan: WorkoutPlan; copied_exercises: number }>(
        `/api/workouts/plans/${id}/duplicate`,
        { method: 'POST', body: JSON.stringify(data ?? {}) },
      ),

    delete: (id: string) =>
      http<{ message: string }>(`/api/workouts/plans/${id}`, { method: 'DELETE' }),

    /**
     * Archive or restore a plan.
     *
     * Archived plans keep their exercises, assignments and history; they just
     * stop appearing in the library and cannot be assigned. Deleting a plan a
     * client trained on is not the same action, which is why this exists.
     */
    archive: (id: string) =>
      http<{ message: string }>(`/api/workouts/plans/${id}/archive`, { method: 'POST' }),
    unarchive: (id: string) =>
      http<{ message: string }>(`/api/workouts/plans/${id}/unarchive`, { method: 'POST' }),

    /**
     * Frozen copies of what the plan USED to say.
     *
     * The client's history is safe without this — sessions and sets record
     * what was actually done, independently of the plan. What an edit destroys
     * is the prescription: what the programme said in March, once April's
     * numbers are typed over it.
     *
     * `create` archives the current state and leaves the live plan in place,
     * so its id, its assignments and its clients are untouched. It is a
     * deliberate action, never automatic: the builder autosaves on every field
     * blur, and versioning on write would mint a version per keystroke.
     */
    versions: {
      list: (planId: string) =>
        http<WorkoutPlanVersion[]>(`/api/workouts/plans/${planId}/versions`),
      create: (planId: string) =>
        http<{ message: string; plan: WorkoutPlan; snapshot: { id: string; version: number; exercise_count: number } }>(
          `/api/workouts/plans/${planId}/versions`,
          { method: 'POST' },
        ),
      /** One archived state, with the exercises it prescribed. */
      detail: (planId: string, versionId: string) =>
        http<WorkoutPlan>(`/api/workouts/plans/${planId}/versions/${versionId}`),
      /**
       * Put an archived prescription back on the live plan.
       *
       * The plan keeps its id and its clients; only what it says changes.
       */
      restore: (planId: string, versionId: string) =>
        http<{ message: string; plan: WorkoutPlan }>(
          `/api/workouts/plans/${planId}/versions/${versionId}/restore`,
          { method: 'POST' },
        ),
    },

    /**
     * Granular, id-stable edits to a plan's exercises.
     *
     * `update` above replaces the WHOLE plan: it deletes every exercise row
     * and re-inserts, minting new ids. That is fine for a save button and
     * fatal for autosave — saving Monday would erase Tuesday-Sunday, and
     * every save would invalidate the ids the builder is dragging.
     *
     * These four touch only what they name, so the builder can save on every
     * keystroke and an exercise keeps its id for its whole life.
     */
    exercises: {
      add: (planId: string, data: WorkoutExerciseInput & { exercise_id: string; week_number?: number }) =>
        http<{ message: string; exercise: WorkoutPlanExercise }>(
          `/api/workouts/plans/${planId}/exercises`,
          { method: 'POST', body: JSON.stringify(data) },
        ),
      /**
       * Send only the fields that changed; `null` clears, `0` is kept.
       *
       * `week_number` says WHICH WEEK is being edited, and it matters most
       * when the week has never been written down. A card shown in week 6
       * carries week 1's row id until the server writes week 6 out, so the id
       * in the URL is not necessarily the row that gets changed — the server
       * resolves it to that week's counterpart. Omitting the week edits week
       * 1, which moves every week of the programme at once.
       */
      patch: (planId: string, rowId: string, data: WorkoutExerciseInput & { week_number?: number }) =>
        http<{ message: string; exercise: WorkoutPlanExercise }>(
          `/api/workouts/plans/${planId}/exercises/${rowId}`,
          { method: 'PATCH', body: JSON.stringify(data) },
        ),
      /** Removing from week 6 removes it from week 6 onwards, not from week 1. */
      remove: (planId: string, rowId: string, week?: number) =>
        http<{ message: string }>(
          `/api/workouts/plans/${planId}/exercises/${rowId}${week && week > 1 ? `?week=${week}` : ''}`,
          { method: 'DELETE' },
        ),
      /**
       * Reorder one day. `exerciseIds` must list exactly the exercises already
       * on that day, in their new order — the server rejects anything else
       * rather than silently moving a row in from elsewhere.
       */
      reorder: (planId: string, day: number, exerciseIds: string[], week?: number) =>
        http<{ message: string; count: number }>(
          `/api/workouts/plans/${planId}/days/${day}/order${week && week > 1 ? `?week=${week}` : ''}`,
          { method: 'PUT', body: JSON.stringify({ exercise_ids: exerciseIds }) },
        ),
    },

    /**
     * Put an edited week back on the progression rule.
     *
     * Deletes that week's own rows, so it derives again — and so do the weeks
     * after it, unless they carry edits of their own. Week 1 is refused by the
     * server: it is the programme, not an edit of it.
     */
    resetWeek: (planId: string, week: number) =>
      http<{ message: string; week: number; removed: number }>(
        `/api/workouts/plans/${planId}/weeks/${week}`,
        { method: 'DELETE' },
      ),
  },
  assignments: {
    list: (params: { client_id: string; status?: string }) =>
      http<WorkoutAssignment[]>(`/api/workouts/assignments${buildQs(params)}`),
    detail: (id: string) =>
      http<WorkoutAssignmentDetail>(`/api/workouts/assignments/${id}`),
    /** End a programme without deleting it; the row keeps its history. */
    retire: (id: string, data?: { status?: 'completed' | 'cancelled' | 'paused'; reason?: string }) =>
      http<{ message: string; assignment: WorkoutAssignment }>(
        `/api/workouts/assignments/${id}/retire`,
        { method: 'POST', body: JSON.stringify(data || {}) },
      ),
  },
  assign: (data: { workout_plan_id: string; client_id: string; start_date?: string; end_date?: string; notes?: string }) =>
    http<{ message: string; assignment: WorkoutAssignment; screening_warnings?: string[] }>('/api/workouts/assign', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateProgress: (id: string, data: { progress_pct: number }) =>
    http<{ message: string; assignment: WorkoutAssignment }>(`/api/workouts/assignments/${id}/progress`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};

// ── Exercise Library ─────────────────────────────────────────────
// Points at /api/exercises — the single source of truth. The old
// /api/workouts/exercises writers are gone; they wrote flat columns and left
// rows unslugged, unlinked and unsearchable.
export const exercises = {
  /** Search + filter + paginate. Server does the work; the client just asks. */
  list: (params?: Record<string, string | number>) =>
    http<ExerciseListResult>(`/api/exercises${buildQs(params)}`),

  /** Filter rail with live counts, scoped to what the caller may see. */
  meta: () => http<ExerciseMeta>('/api/exercises/meta'),

  get: (idOrSlug: string) => http<LibraryExercise>(`/api/exercises/${idOrSlug}`),

  favorites: () =>
    http<{ exercises: LibraryExercise[]; total: number }>('/api/exercises/favorites'),

  recent: (limit = 20) =>
    http<{ exercises: LibraryExercise[]; total: number }>(`/api/exercises/recent?limit=${limit}`),

  versions: (id: string) =>
    http<{ versions: ExerciseVersion[]; total: number }>(`/api/exercises/${id}/versions`),

  /** Live duplicate detection for the creator — call while the user types. */
  checkName: (name: string, excludeId?: string) =>
    http<{ available: boolean; slug: string; conflict: { id: string; name: string } | null }>(
      `/api/exercises/check-name${buildQs({ name, ...(excludeId ? { exclude_id: excludeId } : {}) })}`
    ),

  create: (data: Record<string, unknown>) =>
    http<{ message: string; exercise: LibraryExercise }>('/api/exercises', {
      method: 'POST', body: JSON.stringify(data),
    }),

  update: (id: string, data: Record<string, unknown>) =>
    http<{ message: string; exercise: LibraryExercise }>(`/api/exercises/${id}`, {
      method: 'PUT', body: JSON.stringify(data),
    }),

  duplicate: (id: string, name?: string) =>
    http<{ message: string; exercise: LibraryExercise }>(`/api/exercises/${id}/duplicate`, {
      method: 'POST', body: JSON.stringify(name ? { name } : {}),
    }),

  /** Hides from pickers without touching any programme already using it. */
  archive: (id: string, archived = true) =>
    http<{ message: string }>(`/api/exercises/${id}/archive`, {
      method: 'POST', body: JSON.stringify({ archived }),
    }),

  /** Soft delete. Returns how many plans/logs still reference the row. */
  delete: (id: string) =>
    http<{ message: string; still_referenced: { in_plans: number; in_logs: number } }>(
      `/api/exercises/${id}`, { method: 'DELETE' }
    ),

  favorite: (id: string, favorite = true) =>
    http<{ message: string; is_favorite: boolean }>(`/api/exercises/${id}/favorite`, {
      method: 'POST', body: JSON.stringify({ favorite }),
    }),

  /** Called when an exercise is added to a programme, to feed "recent". */
  markUsed: (id: string) =>
    http<{ ok: boolean }>(`/api/exercises/${id}/use`, { method: 'POST' }),
};

// ── Diet / Nutrition ──────────────────────────────────────────────
export const diet = {
  foods: {
    list: (params?: Record<string, string | number>) =>
      http<FoodRef[]>(`/api/diet/foods${buildQs(params)}`, { ttl: 60_000 }),
    create: (data: Record<string, unknown>) =>
      http<{ message: string; food: FoodRef }>('/api/diet/foods', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  meals: {
    list: (params?: Record<string, string | number>) =>
      http<Meal[]>(`/api/diet/meals${buildQs(params)}`),
    create: (data: Record<string, unknown>) =>
      http<{ message: string; meal: Meal }>('/api/diet/meals', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  templates: {
    list: (params?: Record<string, string | number>) =>
      http<DietTemplate[]>(`/api/diet/templates${buildQs(params)}`),
    create: (data: Record<string, unknown>) =>
      http<{ message: string; template: DietTemplate }>('/api/diet/templates', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
  assign: (data: { diet_template_id: string; client_id: string; start_date?: string; end_date?: string; notes?: string }) =>
    http<{ message: string; assignment: DietAssignment }>('/api/diet/assign', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  assignments: {
    list: (params: { client_id: string; status?: string }) =>
      http<DietAssignment[]>(`/api/diet/assignments${buildQs(params)}`),
    update: (id: string, status: 'completed' | 'cancelled' | 'paused') =>
      http<{ message: string; assignment: DietAssignment }>(`/api/diet/assignments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
  },
  /**
   * Save a reviewed AI diet as the studio's own template, its meals and an
   * active assignment to the client — one transaction on the server.
   */
  saveFromAi: (data: { client_id: string; generation_id?: string; plan?: AiDietPlan }) =>
    http<{
      message: string; template_id: string; name: string; meals: number; foods?: number;
      generation_id?: string; targets_stale?: boolean; assignment: DietAssignment;
    }>('/api/diet/plans/from-ai', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  tracker: {
    get: (params: { client_id: string; date?: string }) =>
      http<{ today: NutritionLog | null; history: NutritionLog[] }>(`/api/diet/tracker${buildQs(params)}`),
    update: (data: { client_id: string; log_date?: string; calories_consumed?: number | null; protein_g?: number | null; carbs_g?: number | null; fats_g?: number | null; water_glasses?: number | null; notes?: string | null }) =>
      http<{ message: string; log: NutritionLog }>('/api/diet/tracker', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
  fitnessProfile: {
    get: (clientId: string) =>
      http<unknown>(`/api/diet/fitness-profile/${clientId}`),
    update: (clientId: string, data: Record<string, unknown>) =>
      http<{ message: string; profile: unknown }>(`/api/diet/fitness-profile/${clientId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
  supplements: {
    list: () => http<unknown[]>('/api/diet/supplements'),
  },
};

// ── Workout Generator ────────────────────────────────────────────
//
// The backend recomputes the session from the live library and the client's
// recorded constraints, so the response — not a client-side draft — is what
// the builder should render. Generation never writes; the trainer saves
// through the plan endpoints.

interface TrainingMaxSuggestion {
  suggested_kg: number | null;
  /** Always false: a max is raised by a trainer, never by the engine. */
  applied: false;
  reason: string;
}

export interface TrainingMaxLift {
  exercise_id: string;
  name: string;
  lift: string;
  training_max_kg: number | null;
  source: string | null;
  best_e1rm_kg: number | null;
  best_e1rm_date: string | null;
  suggestion: TrainingMaxSuggestion;
}

export const workoutGenerator = {
  preview: (clientId: string, data: {
    goal?: string;
    experience?: string;
    avoidPatterns?: string[];
    avoidMuscles?: string[];
    equipment?: string[];
    maxDifficulty?: string;
    includeCardio?: boolean;
    cardioMinutes?: number;
    modality?: string;
    // Additive FITT/heart-rate inputs. Omitted values keep the application defaults.
    cardioIntensity?: string;
    cardioMethod?: string;
    cardioFrequencyPerWeek?: number;
    cardioProgramType?: string;
    age?: number;
    restingHeartRate?: number;
    measuredMaxHeartRate?: number;
    hasVerified1RM?: boolean;
    // The training week to draft. Omitted values come from the client record.
    daysPerWeek?: number;
    sessionMinutes?: number;
    /** Ask for a whole powerlifting block instead of one generic week. */
    periodization?: 'powerlifting_block';
    blockWeeks?: number;
  }) =>
    http<{
      data: {
        client: { id: string; name: string };
        draft: import('../../generated-workout').GeneratedWorkout;
        poolSize: number;
        validation: { ok: boolean; problems: string[] };
      };
    }>(`/api/pt-os/clients/${clientId}/workout-generator/preview`, {
      method: 'POST',
      body: JSON.stringify(data),
    }).then((r) => r.data),

  /**
   * The trainer's training maxes for one client, plus what the logged e1RM
   * suggests each could be. The suggestion is advisory: it is never applied.
   */
  trainingMaxes: {
    list: (clientId: string) =>
      http<{
        data: {
          client: { id: string; name: string };
          experience: string;
          training_maxes: Array<{
            exercise_id: string; training_max_kg: number; source_e1rm_kg: number | null;
            source: string; notes: string | null; updated_at: string;
          }>;
          lifts: TrainingMaxLift[];
        };
      }>(`/api/pt-os/clients/${clientId}/training-maxes`).then((r) => r.data),

    set: (clientId: string, exerciseId: string, data: {
      training_max_kg: number; source_e1rm_kg?: number; notes?: string;
    }) =>
      http<{
        data: {
          exercise_id: string; training_max_kg: string; source_e1rm_kg: string | null;
          source: string; notes: string | null; updated_at: string;
        };
      }>(`/api/pt-os/clients/${clientId}/training-maxes/${exerciseId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }).then((r) => r.data),
  },
};
