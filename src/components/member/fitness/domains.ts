// The seven fitness categories the member portal shows, read from the stored
// assessment.
//
// The points were calculated by the trainer's scoring engine and stored on the
// row; this file only divides them by the denominator the battery actually
// measured and asks the shared `tierForScore` for a label. Nothing is re-scored
// here. A category with no stored points stays "not assessed" all the way
// through — it is never turned into a zero.

import { spectrum } from '@/components/member/memberTheme';
import {
  classifyBmi, classifyBodyFat, classifyBp, classifyRhr, classifySpo2,
  classifyWaistRisk, classifyWhrRisk, scoreNum, scoresFromAssessmentRow,
  STEP_MAX, tierForScore,
  type FitnessTier, type Gender,
} from '@/lib/fitness-calculations';
import type { MeFitnessAssessment } from '@/lib/api';

export type CategoryKey =
  | 'bp' | 'anthropometric' | 'body' | 'cardio'
  | 'strength' | 'endurance' | 'flexibility';

export interface CategoryMeasurement {
  label: string;
  value: string;
  note: string | null;
}

export interface FitnessCategory {
  key: CategoryKey;
  /** The name the framework uses, never shortened on the card. */
  label: string;
  /** The compact form for the body map legend. */
  shortLabel: string;
  /** Decorative identity colour; status still comes from the shared tokens. */
  color: string;
  /** Stored points. Null means "not scored", never zero. */
  points: number | null;
  /** The denominator this battery actually measured. */
  max: number;
  /** Points as a percentage of `max`; null when not scored. */
  pct: number | null;
  tier: FitnessTier | null;
  status: string;
  assessed: boolean;
  measurements: CategoryMeasurement[];
  summary: string[];
}

export type AssessmentState = 'complete' | 'reduced' | 'partial';

// Deep enough that the white marker number clears AA on the fill.
const CATEGORY_COLOR: Record<CategoryKey, string> = {
  bp: spectrum.pink[700],
  anthropometric: spectrum.orange[700],
  body: spectrum.violet[600],
  cardio: spectrum.indigo[600],
  strength: spectrum.teal[700],
  endurance: spectrum.cyan[700],
  flexibility: spectrum.pink[600],
};

function fixed(value: number | null, decimals = 1): string | null {
  if (value == null) return null;
  return String(parseFloat(value.toFixed(decimals)));
}

function pointsText(value: number): string {
  return Number.isInteger(value) ? String(value) : String(parseFloat(value.toFixed(1)));
}

function sexOf(gender: string | null | undefined): Gender | null {
  const g = (gender ?? '').toLowerCase();
  if (g === 'male' || g === 'm') return 'Male';
  if (g === 'female' || g === 'f') return 'Female';
  return null;
}

function measurement(label: string, value: string | null, note: string | null = null): CategoryMeasurement | null {
  if (!value) return null;
  return { label, value, note: note || null };
}

function line(value: string | null, note: string | null = null): string | null {
  if (!value) return null;
  return note ? `${value} · ${note}` : value;
}

function compact(lines: (string | null)[]): string[] {
  return lines.filter((v): v is string => Boolean(v)).slice(0, 3);
}

function category(
  key: CategoryKey,
  label: string,
  shortLabel: string,
  points: number | null,
  max: number,
  measurements: CategoryMeasurement[],
  summary: string[],
): FitnessCategory {
  const assessed = points != null;
  const pct = assessed && max > 0 ? Math.round((points / max) * 1000) / 10 : null;
  const tier = assessed ? tierForScore(pct) : null;
  return {
    key,
    label,
    shortLabel,
    color: CATEGORY_COLOR[key],
    points,
    max,
    pct,
    tier,
    status: assessed ? (tier ?? 'Scored') : measurements.length > 0 ? 'Not scored' : 'Not assessed',
    assessed,
    measurements,
    summary,
  };
}

/**
 * Seven categories, in the framework's step order.
 *
 * `scoresFromAssessmentRow` returns null step points for v1 rows: their columns
 * held 0–100 component averages, not points out of a step maximum, so reading
 * them as this framework's scores would invent fractions. Those rows still show
 * their recorded measurements, with a neutral "not scored" status.
 */
export function categoriesFrom(
  assessment: MeFitnessAssessment,
  gender: string | null,
): FitnessCategory[] {
  const scores = scoresFromAssessmentRow(assessment as unknown as Record<string, unknown>);
  const sex = sexOf(gender);
  const n = scoreNum;

  const systolic = n(assessment.bp_systolic);
  const diastolic = n(assessment.bp_diastolic);
  const bpCategory = assessment.bp_category ?? classifyBp(systolic, diastolic);
  const rhr = n(assessment.resting_heart_rate);
  const rhrCategory = assessment.rhr_category ?? classifyRhr(rhr);
  const spo2 = n(assessment.resting_spo2);
  const spo2Category = assessment.spo2_category ?? classifySpo2(spo2);
  const bpMeasurements = [
    measurement('Blood pressure', systolic != null || diastolic != null
      ? `${systolic ?? '—'}/${diastolic ?? '—'} mmHg` : null, bpCategory),
    measurement('Resting heart rate', rhr == null ? null : `${fixed(rhr, 0)} bpm`, rhrCategory),
    measurement('Resting SpO₂', spo2 == null ? null : `${fixed(spo2, 0)}%`, spo2Category),
  ].filter((m): m is CategoryMeasurement => m != null);

  const bmi = n(assessment.bmi);
  const bmiCategory = assessment.bmi_category ?? classifyBmi(bmi);
  const waist = n(assessment.waist_iliac_cm) ?? n(assessment.waist_cm);
  const waistRisk = assessment.waist_risk ?? classifyWaistRisk(waist, sex);
  const whr = n(assessment.waist_hip_ratio);
  const whrRisk = assessment.whr_risk ?? classifyWhrRisk(whr, sex);
  const anthropometricMeasurements = [
    measurement('BMI', fixed(bmi), bmiCategory),
    measurement('Waist (iliac)', waist == null ? null : `${fixed(waist)} cm`, waistRisk),
    measurement('Waist-hip ratio', fixed(whr, 2), whrRisk),
  ].filter((m): m is CategoryMeasurement => m != null);
  const anthropometricPresent = [bmi != null, waist != null && sex != null, whr != null && sex != null]
    .filter(Boolean).length;
  // The framework divides this step across the three parameters the client could
  // be measured on, so a one-parameter battery has a 3.3 denominator, not 10.
  const anthropometricMax = anthropometricPresent === 0
    ? STEP_MAX.anthropometric
    : Math.round(((STEP_MAX.anthropometric * anthropometricPresent) / 3) * 10) / 10;

  const bodyFat = n(assessment.body_fat_pct);
  const bodyFatCategory = classifyBodyFat(bodyFat, sex);
  const muscle = n(assessment.muscle_mass_pct);
  const visceral = n(assessment.visceral_fat);
  const lean = n(assessment.lean_body_mass_kg);
  const fatMass = n(assessment.fat_mass_kg);
  const bodyWater = n(assessment.body_water_pct);
  const bodyMeasurements = [
    measurement('Body fat', bodyFat == null ? null : `${fixed(bodyFat)}%`, bodyFatCategory),
    measurement('Muscle mass', muscle == null ? null : `${fixed(muscle)}%`),
    measurement('Visceral fat', fixed(visceral)),
    measurement('Lean body mass', lean == null ? null : `${fixed(lean, 2)} kg`),
    measurement('Fat mass', fatMass == null ? null : `${fixed(fatMass, 2)} kg`),
    measurement('Body water', bodyWater == null ? null : `${fixed(bodyWater)}%`),
    measurement('Method', assessment.body_comp_method),
  ].filter((m): m is CategoryMeasurement => m != null);

  const vo2 = n(assessment.vo2_max);
  const cardioMeasurements = [
    measurement('Test', assessment.cardio_test_type),
    measurement('VO₂ max', vo2 == null ? null : `${fixed(vo2, 2)} mL/kg/min`, assessment.cardio_category),
    measurement('Rating', assessment.cardio_category),
  ].filter((m): m is CategoryMeasurement => m != null);

  const strengthExercises = [assessment.strength_exercise, assessment.strength_exercise_2]
    .filter((v): v is string => Boolean(v));
  const strengthRatings = [assessment.strength_category, assessment.strength_category_2]
    .filter((v): v is string => Boolean(v));
  const strengthCount = strengthRatings.length;
  const strengthMeasurements = [
    measurement('Exercise 1', assessment.strength_exercise, assessment.strength_category),
    measurement('Exercise 2', assessment.strength_exercise_2, assessment.strength_category_2),
  ].filter((m): m is CategoryMeasurement => m != null);

  const enduranceTests = [assessment.endurance_test_type, assessment.endurance_test_type_2]
    .filter((v): v is string => Boolean(v));
  const enduranceRatings = [assessment.endurance_category, assessment.endurance_category_2]
    .filter((v): v is string => Boolean(v));
  const enduranceCount = enduranceRatings.length;
  const enduranceMeasurements = [
    measurement('Test 1', assessment.endurance_test_type, assessment.endurance_category),
    measurement('Test 2', assessment.endurance_test_type_2, assessment.endurance_category_2),
  ].filter((m): m is CategoryMeasurement => m != null);

  const flexibilityRatings = [assessment.flexibility_category, assessment.flexibility_category_2]
    .filter((v): v is string => Boolean(v));
  // `has_asymmetry` is stored false on a test that never ran, so it only counts
  // as a reading once the battery itself carries a score.
  const flexibilityTested = scores.mobilityScore != null || flexibilityRatings.length > 0;
  const flexibilityMeasurements = [
    measurement('Flexibility rating', assessment.flexibility_category),
    measurement('Second rating', assessment.flexibility_category_2),
    measurement('Symmetry', !flexibilityTested || assessment.has_asymmetry == null
      ? null
      : assessment.has_asymmetry ? 'Asymmetry noted' : 'No asymmetry recorded'),
  ].filter((m): m is CategoryMeasurement => m != null);

  const strengthMax = strengthCount > 0 ? 7.5 * strengthCount : STEP_MAX.strength;
  const enduranceMax = enduranceCount > 0 ? 7.5 * enduranceCount : STEP_MAX.endurance;

  return [
    category('bp', 'Blood Pressure', 'Blood pressure', scores.bpPoints,
      scores.bpPoints == null ? 0 : STEP_MAX.bp, bpMeasurements,
      compact([
        line(bpMeasurements[0]?.value ?? null, bpCategory),
        line(bpMeasurements[1]?.value ?? null, rhrCategory),
        line(bpMeasurements[2]?.value ?? null, spo2Category),
      ])),
    category('anthropometric', 'Anthropometric Data', 'Anthropometric', scores.anthropometricPoints,
      scores.anthropometricPoints == null ? 0 : anthropometricMax, anthropometricMeasurements,
      compact([
        line(bmi == null ? null : `BMI ${fixed(bmi)}`, bmiCategory),
        line(waist == null ? null : `Waist ${fixed(waist)} cm`, waistRisk),
        line(whr == null ? null : `WHR ${fixed(whr, 2)}`, whrRisk),
      ])),
    category('body', 'Body Composition', 'Body composition', scores.bodyCompositionScore,
      scores.bodyCompositionScore == null ? 0 : STEP_MAX.bodyComposition, bodyMeasurements,
      compact([
        line(bodyFat == null ? null : `${fixed(bodyFat)}% body fat`, bodyFatCategory),
        line(muscle == null ? null : `${fixed(muscle)}% muscle mass`),
        line(visceral == null ? null : `Visceral fat ${fixed(visceral)}`),
      ])),
    category('cardio', 'Cardiorespiratory Endurance', 'Cardio', scores.cardioScore,
      scores.cardioScore == null ? 0 : STEP_MAX.cardio, cardioMeasurements,
      compact([
        assessment.cardio_category,
        line(vo2 == null ? null : `${fixed(vo2, 2)} mL/kg/min`, 'VO₂ max'),
        assessment.cardio_test_type,
      ])),
    category('strength', 'Muscular Strength', 'Strength', scores.strengthScore,
      scores.strengthScore == null ? 0 : strengthMax, strengthMeasurements,
      compact([
        strengthExercises.length > 0 ? strengthExercises.join(' · ') : null,
        assessment.strength_category == null
          ? null
          : `${assessment.strength_exercise ?? 'Test 1'}: ${assessment.strength_category}`,
        assessment.strength_category_2 == null
          ? null
          : `${assessment.strength_exercise_2 ?? 'Test 2'}: ${assessment.strength_category_2}`,
      ])),
    category('endurance', 'Muscular Endurance', 'Endurance', scores.enduranceScore,
      scores.enduranceScore == null ? 0 : enduranceMax, enduranceMeasurements,
      compact([
        enduranceTests.length > 0 ? enduranceTests.join(' · ') : null,
        assessment.endurance_category == null
          ? null
          : `${assessment.endurance_test_type ?? 'Test 1'}: ${assessment.endurance_category}`,
        assessment.endurance_category_2 == null
          ? null
          : `${assessment.endurance_test_type_2 ?? 'Test 2'}: ${assessment.endurance_category_2}`,
      ])),
    category('flexibility', 'Flexibility', 'Flexibility', scores.mobilityScore,
      scores.mobilityScore == null ? 0 : STEP_MAX.flexibility, flexibilityMeasurements,
      compact([
        flexibilityRatings.length > 0 ? flexibilityRatings.join(' · ') : null,
        !flexibilityTested || assessment.has_asymmetry == null
          ? null
          : assessment.has_asymmetry ? 'Asymmetry noted' : 'No asymmetry recorded',
      ])),
  ];
}

/** Which of the seven categories carry a stored score. */
export function assessedCount(categories: FitnessCategory[]): number {
  return categories.filter((c) => c.assessed).length;
}

/**
 * "Complete" needs all seven categories *and* the full 100-point denominator.
 * A battery that measured all seven steps but fewer points (a one-side strength
 * test, three ROM tests) is its own state; a partial battery is neither.
 */
export function assessmentState(
  assessment: MeFitnessAssessment,
  categories: FitnessCategory[],
): AssessmentState {
  const available = assessedCount(categories);
  if (available < categories.length) return 'partial';
  const max = scoreNum(assessment.overall_max);
  return max === 100 ? 'complete' : 'reduced';
}

/** The headline status, in words. A partial score never earns a tier. */
export function overallStatus(
  assessment: MeFitnessAssessment,
  categories: FitnessCategory[],
): { label: string; tone: 'good' | 'brand' | 'warning' | 'danger' | 'neutral' } {
  const state = assessmentState(assessment, categories);
  if (state === 'complete') {
    if (assessment.tier === 'Needs Attention') return { label: assessment.tier, tone: 'danger' };
    if (assessment.tier === 'Moderate') return { label: assessment.tier, tone: 'warning' };
    return { label: assessment.tier ?? 'Complete assessment', tone: 'good' };
  }
  if (state === 'reduced') {
    return { label: 'All categories scored', tone: 'brand' };
  }
  return { label: 'Partial assessment', tone: 'warning' };
}

/** "Week 8", "Initial", "Follow up". */
export function assessmentLabel(type: string | null): string {
  if (!type) return 'Assessment';
  const words = type.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The difference in stored overall score, only when both rows share a
 *  denominator. Anything else is "not comparable", never a made-up delta. */
export function overallDelta(
  current: MeFitnessAssessment,
  previous: MeFitnessAssessment | undefined,
): number | 'not-comparable' | null {
  if (!previous) return null;
  const a = scoreNum(previous.overall_fitness_score);
  const b = scoreNum(current.overall_fitness_score);
  if (a == null || b == null) return null;
  const aMax = scoreNum(previous.overall_max);
  const bMax = scoreNum(current.overall_max);
  if (aMax == null || bMax == null || aMax !== bMax) return 'not-comparable';
  return Math.round((b - a) * 10) / 10;
}

/** Points as "4 / 10" (one decimal only when the denominator has one). */
export function scoreLabel(category: FitnessCategory): string {
  if (category.points == null) return '—';
  const max = Number.isInteger(category.max) ? String(category.max) : pointsText(category.max);
  return `${pointsText(category.points)} / ${max}`;
}
