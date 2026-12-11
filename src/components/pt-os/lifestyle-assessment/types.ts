// Shared form shape for the Lifestyle Assessment module — imported by the
// main page and every step component so they don't depend on each other.

import { todayISO } from '@/lib/forms/domain';
import type {
  OccupationType, DailyStepsBracket, SmokingStatus, AlcoholStatus, RecoveryQuality,
  StressManagementTechnique,
} from '@/lib/lifestyle-calculations';

export interface CoachNotes {
  recovery: string;
  nutrition: string;
  lifestyle: string;
  stress: string;
  sleep: string;
  special_instructions: string;
}

export interface LifestyleFormData {
  assessmentDate: string;

  // Step 1 — Sleep
  sleepDurationHours: string;
  bedTime: string;
  wakeTime: string;
  sleepQuality: string;

  // Step 2 — Stress
  stressLevel: string;
  mentalHealthPerception: string;
  stressManagementTechniques: StressManagementTechnique[];

  // Step 3 — Occupation & Activity
  occupationType: OccupationType | '';
  dailyStepsBracket: DailyStepsBracket | '';

  // Smoking & Alcohol
  smokingStatus: SmokingStatus | '';
  cigarettesPerDay: string;
  yearsSmoking: string;
  alcoholStatus: AlcoholStatus | '';
  drinksPerWeek: string;

  // Step 5 — Additional Lifestyle Factors
  screenTimeBracket: '<2' | '2_4' | '4_6' | '6_8' | '8_plus' | '';
  sittingHours: string;
  mealRegularity: 'regular' | 'irregular' | 'inconsistent' | '';
  travelFrequency: 'rarely' | 'monthly' | 'weekly' | 'daily' | '';
  energyLevel: string;
  recoveryQuality: RecoveryQuality | '';

  coachNotes: CoachNotes;
}

export interface FormErrors {
  sleep?: string;
  stress?: string;
  occupationActivity?: string;
  smokingAlcohol?: string;
  additionalFactors?: string;
}

// Water, meals and food preference are asked in Nutrition, and motivation in
// Goal: asking them here as well gave the client two answers to one question,
// and the two could disagree. Lifestyle's hydration and nutrition scores read
// the latest Nutrition answers instead (the API does this on save; this page
// does the same in its live preview, falling back to an older record's own
// answers when Nutrition has none).
export const STEPS = [
  { id: 1, key: 'sleep', label: 'Sleep' },
  { id: 2, key: 'stress', label: 'Stress & Mental Health' },
  { id: 3, key: 'occupationActivity', label: 'Occupation & Activity' },
  { id: 4, key: 'smokingAlcohol', label: 'Smoking & Alcohol' },
  { id: 5, key: 'additionalFactors', label: 'Additional Factors' },
] as const;

/** "Step 3 of 5", from the list — each step used to hard-code its own
 *  number, and after steps were added and removed they said "of 9". */
export function stepLabel(key: typeof STEPS[number]['key']): string {
  return `Step ${STEPS.findIndex((s) => s.key === key) + 1} of ${STEPS.length}`;
}

export type StepId = typeof STEPS[number]['id'];

/** Sliders on a step that would be saved as null because nobody touched them.
 *  The knob has to sit somewhere; "Not set" is only honest if Next asks first. */
export function unsetSliders(step: StepId, form: LifestyleFormData): string[] {
  const blank = (label: string, value: string) => (value.trim() === '' ? [label] : []);
  if (step === 1) return [...blank('Sleep Duration', form.sleepDurationHours), ...blank('Sleep Quality', form.sleepQuality)];
  if (step === 2) return [...blank('Stress Level', form.stressLevel), ...blank('Mental Health Perception', form.mentalHealthPerception)];
  if (step === 5) return blank('Energy Level', form.energyLevel);
  return [];
}

export function initLifestyleForm(): LifestyleFormData {
  return {
    // The studio's calendar day, not UTC's. Sliders start unset: a default
    // position used to be saved as the client's answer.
    assessmentDate: todayISO(),
    sleepDurationHours: '', bedTime: '', wakeTime: '', sleepQuality: '',
    stressLevel: '', mentalHealthPerception: '', stressManagementTechniques: [],
    occupationType: '', dailyStepsBracket: '',
    smokingStatus: '', cigarettesPerDay: '', yearsSmoking: '',
    alcoholStatus: '', drinksPerWeek: '',
    screenTimeBracket: '', sittingHours: '', mealRegularity: '', travelFrequency: '', energyLevel: '', recoveryQuality: '',
    coachNotes: { recovery: '', nutrition: '', lifestyle: '', stress: '', sleep: '', special_instructions: '' },
  };
}

// One parser for every measurement in the app. See toMeasurementOrNull for
// what the five hand-rolled copies of this used to get wrong.
export { toMeasurementOrNull as n } from '@/lib/forms/normalize';

/** The Coach Notes areas for this assessment, beside the type they key into.
 *  Passed to the shared CoachNotesPanel — see components/pt-os/shared. */
export const COACH_NOTE_FIELDS: { key: keyof CoachNotes & string; label: string }[] = [
  { key: 'recovery', label: 'Recovery' },
  { key: 'nutrition', label: 'Nutrition' },
  { key: 'lifestyle', label: 'Lifestyle' },
  { key: 'stress', label: 'Stress' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'special_instructions', label: 'Special Instructions' },
];
