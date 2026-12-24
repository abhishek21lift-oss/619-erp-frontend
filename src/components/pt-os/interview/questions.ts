// The Client Interview, as four sections a trainer can walk through.
//
// ── Who owns what ──────────────────────────────────────────────────────────
//
// The Interview owns ten client questions: occupation, work type, sitting
// hours, previous workout experience, sports participation, previous physical
// activities, exercise preferences, barriers, motivation and programme
// readiness (1–10). Screen time, sleep, smoking and alcohol belong to the
// Lifestyle Assessment; this screen shows them read-only with a link back and
// never writes a second copy.
//
// The trainer summary is a private note written by the trainer. It is not a
// client answer, so it is not counted in progress.
//
// Legacy answer columns (`lifestyle_meal_regularity`, `lifestyle_training_days`,
// `availability`, `important_client_statements`, and the unused `lifestyle_*`
// copies) stay readable and writable through the API, but this wizard no
// longer asks them. Because saves diff against the stored record, they survive
// untouched.
//
// ── Values are canonical, labels are for people ────────────────────────────
//
// Every option's `value` is what the server stores and the DB's CHECK
// constraints accept. Numbers and selects stay strings while the trainer is
// typing; the API normalises structured answers on save.
//
// ── Progress is what is on the screen ──────────────────────────────────────
//
// A conditional field (occupation detail, challenge detail) counts only while
// it is visible. A progress bar that promises a field the trainer cannot see
// is lying about how much is left.

import type { LucideIcon } from 'lucide-react';
import { Briefcase, Dumbbell, Flag, NotebookPen } from 'lucide-react';

/** Every string-shaped answer the form edits (text, select, and numeric inputs). */
export const TEXT_FIELDS = [
  'occupation_type',
  'job_details',
  'occupation_other_details',
  'lifestyle_sitting_hours',
  'previous_workout_experience',
  'sports_participation',
  'training_history',
  'preferences',
  'challenge_other',
  'motivation',
  'programme_readiness',
  'notes',
] as const;

export type TextField = typeof TEXT_FIELDS[number];
export type InterviewField = TextField | 'training_challenges';

export type Answers = Record<TextField, string> & { training_challenges: string[] };

export interface InterviewOption {
  /** Stored as-is. */
  value: string;
  /** Read by a person. */
  label: string;
}

/** A field only shown while the thing it describes is true. */
export type InterviewCondition = 'occupationOther' | 'challengeOther';

interface ControlBase {
  key: InterviewField;
  /** The control's own accessible name. */
  label: string;
  hint: string;
  showWhen?: InterviewCondition;
}

export type InterviewControl =
  | (ControlBase & { kind: 'text'; rows?: number; maxLength?: number })
  | (ControlBase & { kind: 'select'; options: readonly InterviewOption[] })
  | (ControlBase & {
    kind: 'number';
    mode?: 'integer' | 'decimal';
    min?: number;
    max?: number;
    step?: number;
    suffix?: string;
  })
  | (ControlBase & { kind: 'chips'; options: readonly InterviewOption[] });

export interface InterviewSection {
  /** Anchor id — `#section-<id>`. */
  id: string;
  /** The section's short name, in the anchor nav. */
  label: string;
  /** The section as it is introduced on the page. */
  prompt: string;
  icon: LucideIcon;
  controls: readonly InterviewControl[];
}

const OCCUPATION_TYPES: readonly InterviewOption[] = [
  { value: 'desk_job', label: 'Desk job' },
  { value: 'active_job', label: 'Active job' },
  { value: 'physical_labor', label: 'Physical labour' },
  { value: 'student', label: 'Student' },
  { value: 'homemaker', label: 'Homemaker' },
  { value: 'driver', label: 'Driver' },
  { value: 'healthcare', label: 'Healthcare' },
  { value: 'police', label: 'Police' },
  { value: 'fitness_professional', label: 'Fitness professional' },
  { value: 'retired', label: 'Retired' },
  { value: 'other', label: 'Other' },
];

const SPORTS_PARTICIPATION: readonly InterviewOption[] = [
  { value: 'never', label: 'Never' },
  { value: 'previously', label: 'Previously played' },
  { value: 'currently', label: 'Currently playing' },
];

const EXPERIENCE: readonly InterviewOption[] = [
  { value: 'never', label: 'Never trained' },
  { value: 'beginner', label: 'Beginner — under 6 months' },
  { value: 'intermediate', label: 'Intermediate — 6 months to 2 years' },
  { value: 'advanced', label: 'Advanced — 2+ years' },
];

const CHALLENGES: readonly InterviewOption[] = [
  { value: 'time', label: 'Time' },
  { value: 'work_schedule', label: 'Work schedule' },
  { value: 'motivation', label: 'Motivation' },
  { value: 'confidence', label: 'Confidence' },
  { value: 'pain_or_injury', label: 'Pain or injury' },
  { value: 'fatigue', label: 'Fatigue' },
  { value: 'family', label: 'Family commitments' },
  { value: 'travel', label: 'Travel' },
  { value: 'nutrition', label: 'Nutrition' },
  { value: 'gym_access', label: 'Gym access' },
  { value: 'cost', label: 'Cost' },
  { value: 'other', label: 'Other' },
];

export const INTERVIEW_SECTIONS: readonly InterviewSection[] = [
  {
    id: 'work',
    label: 'Work & lifestyle',
    prompt: 'How does their week look?',
    icon: Briefcase,
    controls: [
      {
        key: 'occupation_type',
        kind: 'select',
        label: 'Occupation',
        hint: 'Their main occupation — also used by the Lifestyle Assessment for activity scoring.',
        options: OCCUPATION_TYPES,
      },
      {
        key: 'occupation_other_details',
        kind: 'text',
        label: 'Describe their occupation',
        hint: 'The occupation they named that is not on the list.',
        rows: 2,
        maxLength: 500,
        showWhen: 'occupationOther',
      },
      {
        key: 'job_details',
        kind: 'text',
        label: 'Work type',
        hint: 'Role, shift pattern, hours on their feet.',
        rows: 3,
        maxLength: 2000,
      },
      {
        key: 'lifestyle_sitting_hours',
        kind: 'number',
        label: 'Sitting hours a day',
        hint: 'A typical day, sitting at work and at home.',
        mode: 'decimal',
        min: 0,
        max: 24,
        step: 0.5,
        suffix: 'h',
      },
    ],
  },
  {
    id: 'training',
    label: 'Training background',
    prompt: 'What training are they bringing with them?',
    icon: Dumbbell,
    controls: [
      {
        key: 'previous_workout_experience',
        kind: 'select',
        label: 'Previous workout experience',
        hint: 'Their history at intake — not their current programme level.',
        options: EXPERIENCE,
      },
      {
        key: 'sports_participation',
        kind: 'select',
        label: 'Sports participation',
        hint: 'Whether they play a sport now, used to, or never have.',
        options: SPORTS_PARTICIPATION,
      },
      {
        key: 'training_history',
        kind: 'text',
        label: 'Previous physical activities',
        hint: 'What they have done, for how long, and how it went.',
        rows: 3,
        maxLength: 2000,
      },
      {
        key: 'preferences',
        kind: 'text',
        label: 'Exercise preferences',
        hint: 'Exercises, styles, and anything they will not do.',
        rows: 2,
        maxLength: 1000,
      },
    ],
  },
  {
    id: 'challenges',
    label: 'Barriers & readiness',
    prompt: 'What gets in the way — and how ready do they feel?',
    icon: Flag,
    controls: [
      {
        key: 'training_challenges',
        kind: 'chips',
        label: 'Barriers they named',
        hint: 'Choose everything they mentioned. Missing is unknown, not none.',
        options: CHALLENGES,
      },
      {
        key: 'challenge_other',
        kind: 'text',
        label: 'What else gets in the way?',
        hint: 'The barrier they named that is not on the list.',
        rows: 2,
        maxLength: 500,
        showWhen: 'challengeOther',
      },
      {
        key: 'motivation',
        kind: 'text',
        label: 'Why now?',
        hint: 'What brought them in today.',
        rows: 2,
        maxLength: 2000,
      },
      {
        key: 'programme_readiness',
        kind: 'number',
        label: 'Programme readiness',
        hint: 'How ready they feel to start and stick with a programme, 1 to 10.',
        mode: 'integer',
        min: 1,
        max: 10,
        step: 1,
        suffix: '/ 10',
      },
    ],
  },
  {
    id: 'summary',
    label: 'Trainer summary',
    prompt: 'What should the team remember?',
    icon: NotebookPen,
    controls: [
      {
        key: 'notes',
        kind: 'text',
        label: 'Trainer summary',
        hint: 'Your observations, not the client’s answers. This is the only part written by you, and it is not counted as a client answer.',
        rows: 4,
        maxLength: 2000,
      },
    ],
  },
] as const;

/** Every field the save may write, in screen order. */
export const INTERVIEW_FIELDS: readonly InterviewField[] = INTERVIEW_SECTIONS
  .flatMap((section) => section.controls.map((control) => control.key));


/** '' is "not answered" for text/number answers; [] is for the chip list. */
export function controlAnswered(value: string | string[]): boolean {
  return Array.isArray(value) ? value.length > 0 : value.trim() !== '';
}

/** The trainer's private summary is not one of the client's answers. */
function countsTowardProgress(control: InterviewControl): boolean {
  return control.key !== 'notes';
}

export function isControlVisible(control: InterviewControl, answers: Answers): boolean {
  if (control.showWhen === 'occupationOther') return answers.occupation_type === 'other';
  if (control.showWhen === 'challengeOther') return answers.training_challenges.includes('other');
  return true;
}

export function visibleControls(section: InterviewSection, answers: Answers): InterviewControl[] {
  return section.controls.filter((control) => isControlVisible(control, answers));
}

/** Answered controls out of the ones currently on screen. */
export function answeredCount(answers: Answers): { answered: number; total: number } {
  let answered = 0;
  let total = 0;
  for (const section of INTERVIEW_SECTIONS) {
    for (const control of visibleControls(section, answers)) {
      if (!countsTowardProgress(control)) continue;
      total += 1;
      if (controlAnswered(answers[control.key])) answered += 1;
    }
  }
  return { answered, total };
}

export function sectionAnswered(
  section: InterviewSection,
  answers: Answers,
): { answered: number; total: number } {
  const controls = visibleControls(section, answers).filter(countsTowardProgress);
  return {
    answered: controls.filter((c) => controlAnswered(answers[c.key])).length,
    total: controls.length,
  };
}

const EMPTY_TEXT = Object.fromEntries(TEXT_FIELDS.map((key) => [key, ''])) as Record<TextField, string>;

export const EMPTY_ANSWERS: Answers = { ...EMPTY_TEXT, training_challenges: [] };

/**
 * The saved record as the strings the controls hold. Postgres returns NUMERIC
 * values with a scale — NUMERIC(4,1) reads '7.0' for the 7 that was stored —
 * and a select matches its option's value exactly, so trailing zeros are
 * trimmed. Without that, a client who sits seven hours a day would show
 * "7.0" and a select would not match.
 */
export function answersFrom(row: Record<string, unknown> | null): Answers {
  const base: Answers = {
    ...EMPTY_ANSWERS,
    training_challenges: [],
  };
  if (!row) return base;
  for (const key of TEXT_FIELDS) {
    const raw = row[key];
    base[key] = raw == null ? '' : String(raw).replace(/\.0+$/, '');
  }
  base.training_challenges = Array.isArray(row.training_challenges)
    ? row.training_challenges.filter((v): v is string => typeof v === 'string')
    : [];
  return base;
}

/** The labels for a chip list, for the read-only summary. */
export function challengeLabels(values: readonly string[]): string[] {
  const byValue = new Map(CHALLENGES.map((option) => [option.value, option.label]));
  return values.map((value) => byValue.get(value) ?? value);
}
