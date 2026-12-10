// Shared form shape for the Nutrition Assessment module — imported by the
// main page and every step component so they don't depend on each other.

import { todayISO } from '@/lib/forms/domain';
import type {
  FoodsToAvoidReason, MealRegularity, EatingOutFrequency,
  WeekendEatingHabits, CravingFrequency, MealPreparer, NutritionBudget,
  Supplement, DigestiveIssue,
} from '@/lib/nutrition-calculations';

export interface CoachNotes {
  dietary_advice: string;
  meal_planning: string;
  supplement_advice: string;
  medical_notes: string;
  special_instructions: string;
}

/** The four-value pattern the diet engine can act on. Not the same list as
 *  `dietPreferences`: 'Jain' and 'Keto' are real preferences with no canonical
 *  pattern, and guessing one would decide a safety question. */
export type DietaryPattern = 'vegetarian' | 'eggetarian' | 'non_vegetarian' | 'vegan';
export type FoodCulture = 'indian' | 'western' | 'mixed';
export type MealTimingPreference = 'early' | 'standard' | 'late' | 'no_preference';

export interface NutritionFormData {
  assessmentDate: string;

  // Step 1 — Diet Preference
  dietPreferences: string[];
  /** Single-select and clearable; '' means nobody recorded it. */
  dietaryPattern: DietaryPattern | '';
  foodCulture: FoodCulture | '';
  regionalCuisines: string[];

  // Step 2 — Food Restrictions
  foodAllergies: string[];
  foodAllergyOther: string;
  foodsToAvoid: string[];
  foodsToAvoidOther: string;
  foodsToAvoidReason: FoodsToAvoidReason | '';

  // Step 3 — Favourite Foods
  favouriteFoods: string[];
  favouriteFoodOther: string;

  // Step 4 — Supplement Usage
  takesSupplements: boolean | null;
  supplements: Supplement[];

  // Step 5 — Digestive Health
  digestiveIssues: DigestiveIssue[] | null;

  // Step 6 — Meal Pattern & Eating Behaviour
  mealsPerDay: string;
  mealTimingPreference: MealTimingPreference | '';
  breakfastRegularity: MealRegularity | '';
  lunchRegularity: MealRegularity | '';
  dinnerRegularity: MealRegularity | '';
  snacksPerDay: string;
  lateNightEating: boolean | null;
  eatingOutFrequency: EatingOutFrequency | '';
  weekendEatingHabits: WeekendEatingHabits | '';
  eatingBehaviours: string[];

  // Step 7 — Hydration & Cravings
  waterIntakeLiters: string;
  teaCupsPerDay: string;
  coffeeCupsPerDay: string;
  softDrinksPerDay: string;
  juicesPerDay: string;
  cravings: string[];
  cravingFrequency: CravingFrequency | '';

  // Step 8 — Context
  mealPreparer: MealPreparer | '';
  nutritionBudget: NutritionBudget | '';
  medicalNotes: string;

  coachNotes: CoachNotes;
}

export interface FormErrors {
  dietPreference?: string;
  foodRestrictions?: string;
  favouriteFoods?: string;
  supplements?: string;
  digestiveHealth?: string;
  mealPatternBehaviour?: string;
  hydrationCravings?: string;
  context?: string;
}

export const STEPS = [
  { id: 1, key: 'dietPreference', label: 'Diet Preference' },
  { id: 2, key: 'foodRestrictions', label: 'Food Restrictions' },
  { id: 3, key: 'favouriteFoods', label: 'Favourite Foods' },
  { id: 4, key: 'supplements', label: 'Supplements' },
  { id: 5, key: 'digestiveHealth', label: 'Digestive Health' },
  { id: 6, key: 'mealPatternBehaviour', label: 'Meal Pattern' },
  { id: 7, key: 'hydrationCravings', label: 'Hydration & Cravings' },
  { id: 8, key: 'context', label: 'Context' },
] as const;

export type StepId = typeof STEPS[number]['id'];

/** "Step 3 of 8", from the list — this wizard had only the numbered tabs. */
export function stepLabel(key: typeof STEPS[number]['key']): string {
  return `Step ${STEPS.findIndex((s) => s.key === key) + 1} of ${STEPS.length}`;
}

export function initNutritionForm(): NutritionFormData {
  return {
    // Local calendar date. `toISOString()` is UTC, so an evening in India
    // saved yesterday and an evening in New York saved tomorrow.
    assessmentDate: todayISO(),
    dietPreferences: [],
    dietaryPattern: '', foodCulture: '', regionalCuisines: [],
    foodAllergies: [], foodAllergyOther: '',
    foodsToAvoid: [], foodsToAvoidOther: '', foodsToAvoidReason: '',
    favouriteFoods: [], favouriteFoodOther: '',
    takesSupplements: null, supplements: [],
    digestiveIssues: null,
    mealsPerDay: '', mealTimingPreference: '',
    breakfastRegularity: '', lunchRegularity: '', dinnerRegularity: '',
    snacksPerDay: '', lateNightEating: null, eatingOutFrequency: '',
    weekendEatingHabits: '', eatingBehaviours: [],
    waterIntakeLiters: '', teaCupsPerDay: '', coffeeCupsPerDay: '', softDrinksPerDay: '', juicesPerDay: '',
    cravings: [], cravingFrequency: '',
    mealPreparer: '', nutritionBudget: '', medicalNotes: '',
    coachNotes: { dietary_advice: '', meal_planning: '', supplement_advice: '', medical_notes: '', special_instructions: '' },
  };
}

// One parser for every measurement in the app. See toMeasurementOrNull for
// what the five hand-rolled copies of this used to get wrong.
export { toMeasurementOrNull as n } from '@/lib/forms/normalize';

/** The Coach Notes areas for this assessment, beside the type they key into.
 *  Passed to the shared CoachNotesPanel — see components/pt-os/shared.
 *  Medical notes are not here: the top-level `medical_notes` field owns them. */
export const COACH_NOTE_FIELDS: { key: keyof CoachNotes & string; label: string }[] = [
  { key: 'dietary_advice', label: 'Dietary Advice' },
  { key: 'meal_planning', label: 'Meal Planning' },
  { key: 'supplement_advice', label: 'Supplement Advice' },
  { key: 'special_instructions', label: 'Special Instructions' },
];
