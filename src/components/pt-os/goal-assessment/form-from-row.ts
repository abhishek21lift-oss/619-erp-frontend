// Reading a saved goal back into the wizard's form shape.
//
// This lives outside the page because a Next.js page module may only export
// its route contract — exporting a helper from page.tsx fails the generated
// route types. It also keeps the mapping testable without mounting the wizard.

import { barrierPlansFor } from '@/lib/goal-plan';
import { dbDay } from '@/lib/format';
import type { BarrierPlan, GoalMeasure, GoalMilestone } from '@/lib/goal-plan';
import { challengeLabels } from '@/components/pt-os/interview/questions';
import { initGoalForm } from './types';
import type { GoalFormData } from './types';

const barrierLabel = (value: string) => challengeLabels([value])[0] ?? value;

/** Goal-creation snapshots read from the Client Interview. */
export interface GoalSnapshot {
  motivationReason: string;
  barriers: string[];
}

export function snapshotFromInterview(interview: {
  motivation?: string | null;
  training_challenges?: string[] | null;
  challenge_other?: string | null;
} | null | undefined): GoalSnapshot {
  const raw = Array.isArray(interview?.training_challenges)
    ? interview.training_challenges.filter((v): v is string => typeof v === 'string')
    : [];
  const other = String(interview?.challenge_other ?? '').trim();
  const hasOther = raw.includes('other');
  const barriers = challengeLabels(raw.filter((v) => v !== 'other'));
  if (hasOther) barriers.push(other || 'Other');
  else if (other) barriers.push(other);
  return {
    motivationReason: String(interview?.motivation ?? '').trim(),
    barriers: [...new Set(barriers.filter(Boolean))],
  };
}

/**
 * The coaching block rides on routine_blueprint, which is written and read by
 * the goal wizard alone. `preferred_training_days`, `short_term_weeks`,
 * `medium_term_weeks` and `milestones` are real columns, so only what has no
 * column lives here — see docs/goal-setting-coaching-fields.md in the backend
 * for the migration that would give these their own columns.
 */
export interface CoachingBlock {
  success_metric?: string;
  confidence_level?: number;
  session_minutes?: number;
  time_of_day?: string;
  barrier_plans?: BarrierPlan[];
}

/** K11 measurable target stored in routine_blueprint.k11 (no migration). */
export interface K11MeasureBlock {
  metric?: 'weight' | 'body_fat' | 'lift' | 'sessions' | 'custom';
  exercise?: string | null;
  label?: string | null;
  current?: number | null;
  target?: number | null;
  unit?: string | null;
}

export interface K11Block {
  measure?: K11MeasureBlock | null;
  client_agreement?: boolean;
  client_expectation?: string | null;
}

export interface RoutineBlueprint {
  experience?: string;
  equipment?: string;
  coaching?: CoachingBlock;
  k11?: K11Block;
}

/**
 * What belongs in routine_blueprint.k11.measure. Weight and body fat already
 * have target_weight / target_body_fat columns, and the backend reads those
 * first — writing them twice let the two copies disagree after a partial
 * update. Everything else has no column and lives here.
 */
export function k11MeasureFor(measure: GoalMeasure | null | undefined): K11MeasureBlock | undefined {
  if (!measure || measure.metric === 'weight' || measure.metric === 'body_fat') return undefined;
  return {
    metric: measure.metric,
    exercise: measure.exercise ?? null,
    label: measure.label ?? null,
    current: measure.current,
    target: measure.target,
    unit: measure.unit || null,
  };
}

/**
 * The target to show for a saved goal. The target columns win for weight and
 * body fat because they are the canonical copy; K11 covers the metrics that
 * have no column. Old rows wrote both, so either path reads the same number.
 */
export function goalMeasureFromRow(row: Record<string, unknown>): GoalMeasure | null {
  const weight = Number(row.target_weight);
  if (row.target_weight != null && Number.isFinite(weight)) {
    return { metric: 'weight', current: null, target: weight, unit: 'kg' };
  }
  const bodyFat = Number(row.target_body_fat);
  if (row.target_body_fat != null && Number.isFinite(bodyFat)) {
    return { metric: 'body_fat', current: null, target: bodyFat, unit: '%' };
  }
  const k11 = ((row.routine_blueprint as RoutineBlueprint | null) || {}).k11;
  const measure = k11?.measure;
  return measure?.metric
    ? { ...measure, metric: measure.metric, current: measure.current ?? null, target: measure.target ?? null, unit: measure.unit ?? '' }
    : null;
}

export function formFromGoalRow(row: Record<string, unknown>): GoalFormData {
  const fresh = initGoalForm();
  const challenges = Array.isArray(row.biggest_challenges) ? (row.biggest_challenges as string[]) : [];
  const lifestyleRaw = (row.lifestyle_readiness as Record<string, boolean> | null) || {};
  const blueprint = (row.routine_blueprint as RoutineBlueprint | null) || {};
  const coaching = blueprint.coaching || {};
  const k11 = blueprint.k11 || {};
  const measure = k11.measure || {};
  // Goals saved before the K11 wizard stored {label, date, type} milestones
  // with no description; reading one untouched crashed the milestones step on
  // `value.length` inside FloatInput, so every saved field is settled here.
  const milestones: GoalMilestone[] = Array.isArray(row.milestones)
    ? (row.milestones as (Partial<GoalMilestone> | null)[]).flatMap((m) =>
        m && typeof m === 'object'
          ? [{
              type: m.type ?? 'short_term',
              label: String(m.label ?? ''),
              date: dbDay(m.date),
              description: String(m.description ?? ''),
            }]
          : [])
    : [];
  const preferred = Array.isArray(row.preferred_training_days) ? (row.preferred_training_days as string[]) : [];
  const metric = measure.metric || (row.target_weight != null ? 'weight' : row.target_body_fat != null ? 'body_fat' : '');
  const barrierLabels = [...new Set(challenges.map(barrierLabel).filter(Boolean))];
  const savedPlans: BarrierPlan[] = (Array.isArray(coaching.barrier_plans) ? coaching.barrier_plans : [])
    .filter((p): p is BarrierPlan => !!p && typeof p === 'object' && typeof p.challenge === 'string')
    .map((p) => ({ challenge: barrierLabel(p.challenge), plan: String(p.plan ?? '') }));
  return {
    ...fresh,
    goalType: (row.goal_type as GoalFormData['goalType']) || '',
    goalName: row.goal_type === 'custom' ? String(row.goal_other ?? '') : '',
    goalDescription: String(row.goal_description ?? ''),
    successMetric: String(coaching.success_metric ?? ''),
    targetMetric: metric,
    targetExercise: String(measure.exercise ?? ''),
    targetStart: measure.current != null ? String(measure.current) : '',
    targetValue: measure.target != null ? String(measure.target) : '',
    targetUnit: metric === 'sessions' ? 'sessions/week' : String(measure.unit ?? 'kg'),
    customMetric: String(measure.label ?? ''),
    targetWeight: row.target_weight != null ? String(row.target_weight) : '',
    targetBodyFat: row.target_body_fat != null ? String(row.target_body_fat) : '',
    targetDate: dbDay(row.target_date),
    priorityGoal: (row.priority_goal as GoalFormData['priorityGoal']) || '',
    clientAgreed: k11.client_agreement === true,
    clientExpectation: String(k11.client_expectation ?? ''),
    motivationLevel: row.motivation_level != null ? String(row.motivation_level) : '7',
    confidenceLevel: coaching.confidence_level != null ? String(coaching.confidence_level) : '7',
    commitmentLevel: row.commitment_level != null ? String(row.commitment_level) : '7',
    motivationReason: String(row.motivation_reason ?? ''),
    biggestChallenges: barrierLabels,
    barrierPlans: barrierPlansFor(barrierLabels, savedPlans),
    lifestyle: { ...fresh.lifestyle, ...lifestyleRaw },
    startingWeightManual: row.starting_weight != null ? String(row.starting_weight) : '',
    startingBodyFatManual: row.starting_body_fat_pct != null ? String(row.starting_body_fat_pct) : '',
    notes: String(row.notes ?? ''),
    trainingDays: row.training_days_per_week != null ? String(row.training_days_per_week) : '3',
    preferredDays: preferred,
    sessionMinutes: coaching.session_minutes != null ? String(coaching.session_minutes) : '60',
    timeOfDay: (coaching.time_of_day as GoalFormData['timeOfDay']) || 'flexible',
    // The blueprint is what the plan was built with; resetting these to the
    // wizard defaults made an edit silently rewrite an advanced client's plan.
    experienceLevel: String(blueprint.experience || fresh.experienceLevel),
    equipment: String(blueprint.equipment || fresh.equipment),
    status: (row.status as GoalFormData['status']) || (row.is_active ? 'active' : 'archived'),
    milestones,
    shortTermWeeks: row.short_term_weeks != null ? String(row.short_term_weeks) : '8',
    mediumTermWeeks: row.medium_term_weeks != null ? String(row.medium_term_weeks) : '12',
    reviewDate: dbDay(row.review_date),
  };
}
