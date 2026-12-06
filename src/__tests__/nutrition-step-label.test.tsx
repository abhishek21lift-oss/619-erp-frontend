// The nutrition wizard was the one assessment wizard whose steps did not say
// where the trainer was; only the numbered tabs carried progress, and on a
// phone the tab labels are the only other cue. Every step now names its place,
// from the same STEPS list the tabs use.
import type React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { initNutritionForm, STEPS } from '@/components/pt-os/nutrition-assessment/types';
import StepDietPreference from '@/components/pt-os/nutrition-assessment/StepDietPreference';
import StepFoodRestrictions from '@/components/pt-os/nutrition-assessment/StepFoodRestrictions';
import StepFavouriteFoods from '@/components/pt-os/nutrition-assessment/StepFavouriteFoods';
import StepSupplements from '@/components/pt-os/nutrition-assessment/StepSupplements';
import StepDigestiveHealth from '@/components/pt-os/nutrition-assessment/StepDigestiveHealth';
import StepMealPatternBehaviour from '@/components/pt-os/nutrition-assessment/StepMealPatternBehaviour';
import StepHydrationCravings from '@/components/pt-os/nutrition-assessment/StepHydrationCravings';
import StepContext from '@/components/pt-os/nutrition-assessment/StepContext';

const form = initNutritionForm();
const set = vi.fn();

const steps: [string, () => React.ReactElement][] = [
  ['dietPreference', () => <StepDietPreference form={form} set={set} />],
  ['foodRestrictions', () => <StepFoodRestrictions form={form} set={set} />],
  ['favouriteFoods', () => <StepFavouriteFoods form={form} set={set} />],
  ['supplements', () => <StepSupplements form={form} set={set} />],
  ['digestiveHealth', () => <StepDigestiveHealth form={form} set={set} />],
  ['mealPatternBehaviour', () => <StepMealPatternBehaviour form={form} set={set} />],
  ['hydrationCravings', () => <StepHydrationCravings form={form} set={set} />],
  ['context', () => <StepContext form={form} set={set} clientId="c1" parq={null} legacyMedicalConditions={[]} />],
];

describe('every nutrition step names its place in the wizard', () => {
  it('has one entry per wizard step', () => {
    expect(steps.map(([key]) => key)).toEqual(STEPS.map((s) => s.key));
  });

  it.each(steps)('%s shows its counter', (key, ui) => {
    render(ui());
    const index = STEPS.findIndex((s) => s.key === key);
    expect(screen.getByText(new RegExp(`Step ${index + 1} of ${STEPS.length}`))).toBeInTheDocument();
  });
});
