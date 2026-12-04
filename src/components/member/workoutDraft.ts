/**
 * Guided workout: the workout in progress, kept on the phone.
 *
 * Every change is saved here and in localStorage first, so a locked phone, a
 * reload or a dropped connection never loses a set. The screen also autosaves
 * the draft to the server (GuidedWorkout.tsx) so the workout can be resumed on
 * another device; the finished workout is submitted once, in one request (see
 * the backend's member-training.service).
 *
 * Pure functions and types only; the screen is GuidedWorkout.tsx.
 */

import type { MeLastPerformance, MeWorkoutLogInput } from '@/lib/api';
import { newRequestId } from '@/lib/requestId';
import { dbDay } from '@/lib/format';
import {
  describePrescription, formatDuration, kindFields, trackingKind, type TrackingKind,
} from '@/lib/training-tracking';

export type DraftSet = {
  /** Kept as text while typing ("62.", ""), parsed when used. */
  weight: string;
  reps: string;
  /**
   * Holds in seconds, cardio in minutes (see `timeUnit`). Optional so a draft
   * saved on the phone before these existed still loads.
   */
  time?: string;
  /** Carries in metres, cardio in kilometres (see `distanceUnit`). */
  distance?: string;
  /** Effort, as the member records it: 0–10, 0–5, and a one-line note. */
  rpe?: string;
  rir?: string;
  /**
   * A warm-up is logged but excluded from volume, PRs and muscle sets. A drop
   * set and an AMRAP are working sets with a name, so they count.
   */
  set_type?: 'warmup' | 'working' | 'dropset' | 'amrap';
  notes?: string;
  done: boolean;
};

/** What the member types into each column, by how the exercise is measured. */
export type SetField = 'weight' | 'reps' | 'time' | 'distance';

export interface SetColumn {
  field: SetField;
  /** Column header. */
  label: string;
  /** Spoken label fragment for the stepper ("weight, kg"). */
  spoken: string;
  inputMode: 'decimal' | 'numeric';
  step: number;
}

const COL: Record<string, SetColumn> = {
  kg:     { field: 'weight', label: 'kg', spoken: 'weight, kg', inputMode: 'decimal', step: 2.5 },
  plusKg: { field: 'weight', label: '+kg', spoken: 'added load, kg', inputMode: 'decimal', step: 2.5 },
  reps:   { field: 'reps', label: 'Reps', spoken: 'reps', inputMode: 'numeric', step: 1 },
  sec:    { field: 'time', label: 'Sec', spoken: 'seconds', inputMode: 'numeric', step: 5 },
  min:    { field: 'time', label: 'Min', spoken: 'minutes', inputMode: 'decimal', step: 1 },
  m:      { field: 'distance', label: 'm', spoken: 'metres', inputMode: 'decimal', step: 5 },
  km:     { field: 'distance', label: 'km', spoken: 'kilometres', inputMode: 'decimal', step: 0.5 },
};

/** The two columns a set row shows. Every kind fits the same two-column row. */
export function setColumns(kind: TrackingKind | undefined): [SetColumn, SetColumn] {
  switch (kind) {
    case 'reps': return [COL.plusKg, COL.reps];
    case 'hold': return [COL.plusKg, COL.sec];
    case 'carry': return [COL.kg, COL.m];
    case 'cardio': return [COL.min, COL.km];
    default: return [COL.kg, COL.reps];
  }
}

export type DraftExercise = {
  name: string;
  /** Library id, when the movement is one the studio's library holds. */
  exercise_id?: string | null;
  /** How it is measured; absent on drafts saved before modes, which were all load × reps. */
  kind?: TrackingKind;
  /** "3 × 8–10 · 60 kg" — what the trainer prescribed, if anything. */
  prescription: string | null;
  rest_seconds: number | null;
  notes: string | null;
  /** Tempo as written ("3-1-1-0"), when the coach prescribed one. */
  tempo?: string | null;
  /** Warm-up sets prescribed before the working sets. */
  warmup_sets?: number | null;
  /** Exercises sharing a value are performed together. */
  superset_group?: string | null;
  /** Coaching cues for this movement, as written. */
  cues?: string[] | null;
  /** Named substitutes when the movement cannot be done as written. */
  alternatives?: Array<string | { name: string; reason?: string; exercise_id?: string }> | null;
  media_url: string | null;
  video_url: string | null;
  /** Heaviest completed set ever, kg — for the "new best" moment. */
  best_kg: number | null;
  /** "60 kg × 8, 65 kg × 6" — the last session's sets, as a reminder. */
  last_summary: string | null;
  /** 'YYYY-MM-DD' of that session. */
  last_date: string | null;
  /** Position in the prescription snapshot, so the server can line them up. */
  prescribed_index?: number | null;
  sets: DraftSet[];
};

export type WorkoutDraft = {
  version: 1;
  request_id: string;
  /** The server session this draft belongs to, once one exists. */
  session_id?: string;
  started_at: string;
  title: string;
  assignment_id: string | null;
  program_name: string | null;
  workout_day: string | null;
  current: number;
  exercises: DraftExercise[];
};

export const DRAFT_KEY = 'member.workout.draft';
export const DEFAULT_REST = 90;
/** A draft older than this is a workout that was abandoned, not paused. */
const DRAFT_MAX_AGE_MS = 12 * 3_600_000;

/** First whole number in a prescription like "8-10" or "12 each side". */
export function firstInt(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const m = /\d+/.exec(String(v));
  return m ? Number(m[0]) : null;
}

export function num(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** "62.5" not "62.50000001"; "" for null. */
export function fmtKg(n: number | null | undefined): string {
  if (n === null || n === undefined) return '';
  return String(Math.round(n * 100) / 100);
}

/** A planned exercise as the member app receives it (see MeWorkoutExercise). */
type PlannedInput = {
  exercise_id?: string | null;
  sets: number | null;
  reps: string | number | null;
  target_weight: number | null;
  tracking_mode?: string | null;
  target_duration_seconds?: number | null;
  target_distance?: number | null;
  target_distance_unit?: string | null;
  tempo?: string | null;
  warmup_sets?: number | null;
  superset_group?: string | null;
  cues?: string[] | null;
  alternatives?: Array<string | { name: string; reason?: string; exercise_id?: string }> | null;
};

/** Target distance in metres, whatever unit the trainer wrote it in. */
function metres(distance: number | null | undefined, unit: string | null | undefined): number | null {
  if (distance == null || !Number.isFinite(distance)) return null;
  if (unit === 'km') return distance * 1000;
  if (unit === 'mile') return Math.round(distance * 1609.344);
  return distance;
}

export function prescriptionOf(x: PlannedInput): string | null {
  const kind = trackingKind(x.tracking_mode);
  if (kind !== 'load_reps') {
    const text = describePrescription({
      kind,
      sets: x.sets,
      reps: firstInt(x.reps),
      target_weight: x.target_weight,
      duration_seconds: x.target_duration_seconds,
      distance: x.target_distance,
      distance_unit: x.target_distance_unit,
    });
    return text || null;
  }
  const parts = [
    x.sets && x.reps ? `${x.sets} × ${x.reps}` : x.sets ? `${x.sets} sets` : x.reps ? `${x.reps} reps` : null,
    x.target_weight != null ? `${fmtKg(x.target_weight)} kg` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

export const keyOf = (name: string) => name.trim().toLowerCase();

/**
 * The sets to start an exercise with. Weights and reps come from, in order:
 * the same set last time, the last set last time, the trainer's target.
 * Nothing is ticked done — a pre-filled number is a suggestion.
 */
export function prefillSets(
  planned: PlannedInput,
  last: MeLastPerformance[string] | undefined,
): DraftSet[] {
  const kind = trackingKind(planned.tracking_mode);
  const shape = kindFields(kind);
  // A run is one effort unless the trainer asked for rounds.
  const fallbackCount = kind === 'cardio' ? 1 : 3;
  const count = Math.max(1, Math.min(10, planned.sets ?? last?.sets.length ?? fallbackCount));
  const plannedReps = shape.reps ? firstInt(planned.reps) : null;
  const targetM = metres(planned.target_distance, planned.target_distance_unit);
  return Array.from({ length: count }, (_, i) => {
    const prev = last?.sets[i] ?? last?.sets[last.sets.length - 1];
    const weight = shape.load === 'none' ? null : prev?.weight_kg ?? planned.target_weight ?? null;
    const reps = plannedReps ?? (shape.reps ? prev?.reps ?? null : null);
    const seconds = planned.target_duration_seconds ?? prev?.duration_seconds ?? null;
    const set: DraftSet = { weight: fmtKg(weight), reps: reps === null ? '' : String(reps), done: false };
    if (shape.duration && seconds != null) {
      set.time = kind === 'cardio' ? fmtKg(Math.round((seconds / 60) * 10) / 10) : String(Math.round(seconds));
    }
    if (shape.distance && targetM != null) {
      set.distance = kind === 'cardio' ? fmtKg(targetM / 1000) : fmtKg(targetM);
    }
    return set;
  });
}

/** Build a draft from planned exercises and what the member did last time. */
export function newDraft(input: {
  title: string;
  assignment_id?: string | null;
  program_name?: string | null;
  workout_day?: string | null;
  exercises: (PlannedInput & {
    name: string;
    rest_seconds?: number | null;
    notes?: string | null;
    media_url?: string | null;
    video_url?: string | null;
    prescribed_index?: number | null;
  })[];
  last: MeLastPerformance;
  now?: Date;
  requestId?: string;
}): WorkoutDraft {
  return {
    version: 1,
    request_id: input.requestId ?? newRequestId(),
    started_at: (input.now ?? new Date()).toISOString(),
    title: input.title,
    assignment_id: input.assignment_id ?? null,
    program_name: input.program_name ?? null,
    workout_day: input.workout_day ?? null,
    current: 0,
    exercises: input.exercises.map((x) => ({
      name: x.name,
      kind: trackingKind(x.tracking_mode),
      prescription: prescriptionOf(x),
      rest_seconds: x.rest_seconds ?? null,
      notes: x.notes ?? null,
      tempo: x.tempo ?? null,
      warmup_sets: x.warmup_sets ?? null,
      superset_group: x.superset_group ?? null,
      cues: x.cues ?? null,
      alternatives: x.alternatives ?? null,
      media_url: x.media_url ?? null,
      video_url: x.video_url ?? null,
      best_kg: input.last[keyOf(x.name)]?.best_kg ?? null,
      last_summary: lastSummary(input.last[keyOf(x.name)]),
      last_date: dbDay(input.last[keyOf(x.name)]?.date) || null,
      prescribed_index: x.prescribed_index ?? null,
      exercise_id: x.exercise_id ?? null,
      // Warm-up rows exist before the member taps anything: the prescription
      // said "3 warm-up sets first", and a label with nowhere to write them
      // was the whole gap. Left blank on purpose — a warm-up load is the
      // member's own ramp, not a number the trainer wrote.
      sets: [
        ...Array.from(
          { length: Math.max(0, Math.min(6, x.warmup_sets ?? 0)) },
          () => ({ weight: '', reps: '', done: false, set_type: 'warmup' as const }),
        ),
        ...prefillSets(x, input.last[keyOf(x.name)]),
      ],
    })),
  };
}

/** "60 kg × 8, 65 kg × 6", "12 reps", "10 min" — at most four sets. */
export function lastSummary(last: MeLastPerformance[string] | undefined): string | null {
  if (!last || last.sets.length === 0) return null;
  const one = (s: MeLastPerformance[string]['sets'][number]) => {
    if (s.weight_kg !== null && s.reps !== null) return `${fmtKg(s.weight_kg)} kg × ${s.reps}`;
    if (s.reps !== null) return `${s.reps} reps`;
    if (s.duration_seconds !== null) {
      const d = formatDuration(s.duration_seconds);
      return s.weight_kg !== null ? `${d} @ ${fmtKg(s.weight_kg)} kg` : d;
    }
    return null;
  };
  const parts = last.sets.map(one).filter(Boolean) as string[];
  if (parts.length === 0) return null;
  return parts.length > 4 ? `${parts.slice(0, 4).join(', ')} +${parts.length - 4}` : parts.join(', ');
}

/** Something was actually done: reps, time held or run, or distance covered. */
export function hasWork(s: DraftSet): boolean {
  return (num(s.reps) ?? 0) > 0 || (num(s.time ?? '') ?? 0) > 0 || (num(s.distance ?? '') ?? 0) > 0;
}

/** A set that counts: ticked, with work in it. */
export function isLogged(s: DraftSet): boolean {
  return s.done && hasWork(s);
}

export function loggedSetCount(d: WorkoutDraft): number {
  return d.exercises.reduce((n, x) => n + x.sets.filter(isLogged).length, 0);
}

/**
 * The next exercise in the same superset whose set at `setIndex` is still
 * unticked, or null when the group is done for that round.
 *
 * A superset is performed back to back, so rest belongs after the last member
 * of the group — not after every set. Returns the exercise's index so the
 * screen can move there.
 */
export function supersetPartner(d: WorkoutDraft, index: number, setIndex: number): number | null {
  const group = d.exercises[index]?.superset_group;
  if (!group) return null;
  for (let k = 1; k < d.exercises.length; k += 1) {
    const j = (index + k) % d.exercises.length;
    const x = d.exercises[j];
    if (x.superset_group !== group) continue;
    const s = x.sets[setIndex];
    if (s && !s.done) return j;
  }
  return null;
}

/** The next exercise still to log: the first with an unfinished set, else the last. */
export function nextExerciseIndex(d: WorkoutDraft): number {
  const i = d.exercises.findIndex((x) => x.sets.some((s) => !isLogged(s)));
  return i === -1 ? Math.max(0, d.exercises.length - 1) : i;
}

/** Exercises with at least one logged set. */
export function exercisesDone(d: WorkoutDraft): number {
  return d.exercises.filter((x) => x.sets.some(isLogged)).length;
}

export function volumeOf(d: WorkoutDraft): number {
  let v = 0;
  for (const x of d.exercises) for (const s of x.sets) {
    if (isLogged(s)) v += (num(s.weight) ?? 0) * (num(s.reps) ?? 0);
  }
  return Math.round(v);
}

/**
 * Would this set beat the member's heaviest ever? A hint for the moment — the
 * server decides what is a personal best when the workout is saved. A first
 * ever lift (no history) is not called a PR here either.
 */
export function beatsBest(set: DraftSet, best: number | null | undefined): boolean {
  const w = num(set.weight);
  return best !== null && best !== undefined && w !== null && w > best && (num(set.reps) ?? 0) > 0;
}

/** The request body: ticked sets only, exercises with none dropped. */
export function toLogInput(d: WorkoutDraft, now: Date = new Date()): MeWorkoutLogInput {
  const minutes = Math.round((now.getTime() - new Date(d.started_at).getTime()) / 60_000);
  return {
    request_id: d.request_id,
    assignment_id: d.assignment_id,
    program_name: d.program_name,
    workout_day: d.workout_day,
    duration_minutes: Math.max(1, Math.min(300, minutes)),
    exercises: d.exercises
      .map((x) => ({
        name: x.name,
        // Omitted when empty so the payload for an ordinary exercise is
        // unchanged; the server treats absent and null the same.
        ...(x.notes ? { notes: x.notes } : {}),
        ...(x.prescribed_index != null ? { prescribed_index: x.prescribed_index } : {}),
        ...(x.exercise_id ? { exercise_id: x.exercise_id } : {}),
        sets: x.sets.filter(isLogged).map((s) => toLogSet(s, x.kind)),
      }))
      .filter((x) => x.sets.length > 0),
  };
}

/** One ticked set in the units the server stores: kg, reps, seconds, metres. */
function toLogSet(s: DraftSet, kind: TrackingKind | undefined): MeWorkoutLogInput['exercises'][number]['sets'][number] {
  const shape = kindFields(kind ?? 'load_reps');
  const time = num(s.time ?? '');
  const distance = num(s.distance ?? '');
  const out: MeWorkoutLogInput['exercises'][number]['sets'][number] = {
    weight_kg: shape.load === 'none' ? null : num(s.weight),
    reps: shape.reps ? num(s.reps) : null,
    ...(s.set_type && s.set_type !== 'working' ? { set_type: s.set_type } : {}),
  };
  if (shape.duration && time !== null) {
    out.duration_seconds = Math.round(kind === 'cardio' ? time * 60 : time);
  }
  if (shape.distance && distance !== null) {
    out.distance_m = Math.round((kind === 'cardio' ? distance * 1000 : distance) * 100) / 100;
  }
  // Clamped here: the server rejects an out-of-range effort and the whole
  // workout would be lost to one typo.
  const rpe = num(s.rpe ?? '');
  if (rpe !== null) out.rpe = Math.max(0, Math.min(10, rpe));
  const rir = num(s.rir ?? '');
  if (rir !== null) out.rir = Math.max(0, Math.min(5, rir));
  const notes = s.notes?.trim();
  if (notes) out.notes = notes.slice(0, 200);
  return out;
}

// ── Persistence ──────────────────────────────────────────────────────────────
// Browser storage can be unavailable (private mode, blocked site data): every
// access is guarded, and the workout still works — it just will not survive
// a reload.

export function saveDraft(d: WorkoutDraft): void {
  try { window.localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* the workout carries on in memory */ }
}

export function clearDraft(): void {
  try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* nothing stored to clear */ }
}

/** The saved workout, if there is a recent, well-formed one. */
export function loadDraft(now: Date = new Date()): WorkoutDraft | null {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(DRAFT_KEY); } catch { return null; }
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as WorkoutDraft;
    const age = now.getTime() - new Date(d.started_at).getTime();
    if (d.version !== 1 || !Array.isArray(d.exercises) || d.exercises.length === 0
      || !Number.isFinite(age) || age > DRAFT_MAX_AGE_MS) {
      clearDraft();
      return null;
    }
    return d;
  } catch {
    clearDraft();
    return null;
  }
}
