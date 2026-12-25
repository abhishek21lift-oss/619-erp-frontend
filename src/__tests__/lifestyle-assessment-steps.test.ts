// One question, one home. Water intake and food preference are asked in the
// Nutrition assessment, and motivation on the Goal. Lifestyle used to ask all
// three as well, so a client had two answers to each — and the two could
// disagree (a "drinks enough water" of 3 L here beside 1 L there). Lifestyle's
// hydration and nutrition scores now read the latest Nutrition answers: the
// API on save, this page for its live preview.
//
// Pinned as a source-text check, as parq-intake-flow.test.ts pins its own
// wizard's structure; mounting the whole wizard (draft autosave, client
// picker, API calls) is out of proportion to what is being guarded.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { STEPS, initLifestyleForm, stepLabel, unsetSliders } from '@/components/pt-os/lifestyle-assessment/types';

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const read = (rel: string) => stripComments(fs.readFileSync(path.join(process.cwd(), 'src', rel), 'utf8'));
const page = read('app/(chrome)/pt-os/lifestyle-assessment/page.tsx');

describe('the lifestyle wizard asks each question once', () => {
  it('has no water, food-preference or motivation question of its own', () => {
    expect(STEPS.map((s) => s.key)).toEqual(['sleep', 'stress', 'occupationActivity', 'smokingAlcohol', 'additionalFactors']);
    expect(page).not.toMatch(/<StepWater|<StepFoodPreference/);
    expect(read('components/pt-os/lifestyle-assessment/StepAdditionalFactors.tsx')).not.toMatch(/motivationToExercise/);
  });

  it('does not send the answers other assessments own, so an older record keeps them', () => {
    const submit = page.slice(page.indexOf('const handleSubmit'), page.indexOf('if (assessmentId)'));
    for (const key of [
      'occupation_type', 'sitting_hours', 'meal_regularity', 'workout_experience_level',
      'water_intake_liters', 'food_preferences', 'motivation_to_exercise',
      'meal_frequency', 'breakfast_habit', 'late_night_eating',
    ]) {
      expect(submit).not.toContain(key);
    }
  });

  it('shows Interview occupation and enrolment level read-only, and no longer asks sitting or meal regularity', () => {
    expect(page).toMatch(/api\.pt\.interviews\.list/);
    expect(page).toMatch(/classifyActivity\(form\.dailyStepsBracket \|\| null, occupation as OccupationType \| null\)/);
    expect(page).not.toContain('form.occupationType');
    expect(page).not.toContain('form.sittingHours');
    expect(page).not.toContain('form.mealRegularity');
    const occupation = read('components/pt-os/lifestyle-assessment/StepOccupationActivity.tsx');
    expect(occupation).not.toMatch(/set\('occupationType'/);
    expect(occupation).toMatch(/From the Client Interview\. Read-only here/);
    expect(occupation).toMatch(/Current Training Level/);
    expect(occupation).toMatch(/From PT Enrolment\. Read-only here\./);
    const extra = read('components/pt-os/lifestyle-assessment/StepAdditionalFactors.tsx');
    expect(extra).not.toMatch(/Sitting Time|Meal Regularity|sittingHours|mealRegularity/);
  });

  it('asks and sends the mental-health and stress-management answers', () => {
    const submit = page.slice(page.indexOf('const handleSubmit'), page.indexOf('if (assessmentId)'));
    expect(submit).toContain('mental_health_perception');
    expect(submit).toContain('stress_management_techniques');
    expect(page).toContain('STRESS_MANAGEMENT_OPTIONS.some');
  });

  it('scores water and meals from the latest Nutrition assessment, then the record', () => {
    expect(page).toMatch(/api\.progress\.nutritionAssessments\.list/);
    expect(page).toMatch(/withNutrition\(nutritionHabits, legacyHabits\(editing\)\)/);
    expect(page).toMatch(/waterIntakeLiters=\{n\(habits\.waterIntakeLiters\)\}/);
    // Nutrition owns the answer; an older Lifestyle record is the fallback.
    expect(page).toMatch(/waterIntakeLiters: nutrition\?\.waterIntakeLiters \|\| legacy\.waterIntakeLiters/);
  });
});

describe('an untouched slider is never saved as an answer', () => {
  it('names the sliders left "Not set" on a step', () => {
    const form = initLifestyleForm();
    expect(unsetSliders(1, form)).toEqual(['Sleep Duration', 'Sleep Quality']);
    expect(unsetSliders(2, form)).toEqual(['Stress Level', 'Mental Health Perception']);
    expect(unsetSliders(3, form)).toEqual([]);
    expect(unsetSliders(4, form)).toEqual([]);
    expect(unsetSliders(5, form)).toEqual(['Energy Level']);
  });

  it('stops naming a slider once it has an answer', () => {
    const form = { ...initLifestyleForm(), sleepDurationHours: '7', stressLevel: '4', energyLevel: '6' };
    expect(unsetSliders(1, form)).toEqual(['Sleep Quality']);
    expect(unsetSliders(2, form)).toEqual(['Mental Health Perception']);
    expect(unsetSliders(5, form)).toEqual([]);
  });

  it('asks on Next before an untouched slider becomes a null answer', () => {
    const fn = page.slice(page.indexOf('const handleNext = '), page.indexOf('const handleStepClick = '));
    expect(fn).toMatch(/unsetSliders\(step, form\)/);
    expect(fn).toMatch(/window\.confirm/);
  });
});

describe('the step counter matches the steps', () => {
  it('numbers from the list, not a number typed into each step', () => {
    // Every heading said "of 9" on a 7-step wizard, and three said the wrong step.
    expect(stepLabel('sleep')).toBe('Step 1 of 5');
    expect(stepLabel('additionalFactors')).toBe('Step 5 of 5');
    const dir = path.join(process.cwd(), 'src/components/pt-os/lifestyle-assessment');
    for (const f of fs.readdirSync(dir).filter((n) => n.startsWith('Step'))) {
      expect(fs.readFileSync(path.join(dir, f), 'utf8')).not.toMatch(/Step \d+ of \d+/);
    }
  });

  it('moves to review on the last step and guards timeline clicks through handleNext', () => {
    expect(page).toMatch(/if \(step === STEPS\.length\) \{ setReviewMode\(true\)/);
    expect(page).toMatch(/onStep=\{handleStepClick\}/);
    const fn = page.slice(page.indexOf('const handleStepClick = '), page.indexOf('const handleBack = '));
    expect(fn).toMatch(/if \(id === step \+ 1\) \{ handleNext\(\); return; \}/);
  });
});
