'use client';

import { Clock3 } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import MultiSelectChips from '@/components/pt-os/MultiSelectChips';
import SearchableSelect from '@/components/pt-os/SearchableSelect';
import type { NutritionFormData, MealTimingPreference } from './types';
import { stepLabel } from './types';
import type { MealRegularity } from '@/lib/nutrition-calculations';

const REGULARITY_OPTIONS: { value: MealRegularity; label: string }[] = [
  { value: 'daily', label: 'Daily' }, { value: 'sometimes', label: 'Sometimes' }, { value: 'never', label: 'Never' },
];

const EATING_OUT_OPTIONS = [
  { value: 'rarely', label: 'Rarely' }, { value: 'weekly', label: 'Weekly' },
  { value: 'frequently', label: 'Frequently' }, { value: 'daily', label: 'Daily' },
];

const WEEKEND_HABITS_OPTIONS = [
  { value: 'similar_to_weekday', label: 'Similar to Weekday' },
  { value: 'somewhat_different', label: 'Somewhat Different' },
  { value: 'very_different_indulgent', label: 'Very Different / Indulgent' },
];

const EATING_BEHAVIOUR_OPTIONS = [
  'Emotional Eating', 'Stress Eating', 'Night Eating', 'Binge Eating', 'Skipped Meals', 'Mindful Eater', 'Slow Eater', 'Fast Eater',
];

const MEAL_TIMING_OPTIONS: { value: MealTimingPreference; label: string }[] = [
  { value: 'early', label: 'Early' },
  { value: 'standard', label: 'Standard' },
  { value: 'late', label: 'Late' },
  { value: 'no_preference', label: 'No preference' },
];

interface RegularityRowProps {
  label: string;
  value: MealRegularity | '';
  onChange: (v: MealRegularity) => void;
}

function RegularityRow({ label, value, onChange }: RegularityRowProps) {
  return (
    <div>
      <p className="mb-2 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>{label}</p>
      <div className="flex gap-2">
        {REGULARITY_OPTIONS.map((o) => {
          const selected = value === o.value;
          return (
            <button
              key={o.value} type="button" onClick={() => onChange(o.value)}
              className="rounded-[11px] px-4 py-2 text-[12.5px] font-[700] transition-all"
              style={{
                background: selected ? 'var(--text-primary)' : 'var(--bg-subtle)',
                color: selected ? 'var(--bg-card)' : 'var(--text-muted)',
                border: selected ? '1.5px solid var(--text-primary)' : '1.5px solid var(--border)',
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface StepMealPatternBehaviourProps {
  form: NutritionFormData;
  set: <K extends keyof NutritionFormData>(key: K, val: NutritionFormData[K]) => void;
  error?: string;
}

export function StepMealPatternBehaviour({ form, set, error }: StepMealPatternBehaviourProps) {
  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
            <Clock3 size={20} color="var(--indigo-300)" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Meal Pattern &amp; Eating Behaviour</h2>
            <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('mealPatternBehaviour')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FloatInput label="Meals Per Day" numeric="integer" value={form.mealsPerDay} onChange={(v) => set('mealsPerDay', v)} />
          <FloatInput label="Snacks Per Day" numeric="integer" value={form.snacksPerDay} onChange={(v) => set('snacksPerDay', v)} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <RegularityRow label="Breakfast" value={form.breakfastRegularity} onChange={(v) => set('breakfastRegularity', v)} />
          <RegularityRow label="Lunch" value={form.lunchRegularity} onChange={(v) => set('lunchRegularity', v)} />
          <RegularityRow label="Dinner" value={form.dinnerRegularity} onChange={(v) => set('dinnerRegularity', v)} />
        </div>

        <div>
          <p className="mb-2 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Meal Timing Preference</p>
          <div className="flex flex-wrap gap-2">
            {MEAL_TIMING_OPTIONS.map((o) => {
              const selected = form.mealTimingPreference === o.value;
              return (
                <button
                  key={o.value} type="button" aria-pressed={selected}
                  aria-label={`Meal timing: ${o.label}`}
                  onClick={() => set('mealTimingPreference', selected ? '' : o.value)}
                  className="rounded-[11px] px-4 py-2 text-[12.5px] font-[700] transition-all"
                  style={{
                    background: selected ? 'var(--text-primary)' : 'var(--bg-subtle)',
                    color: selected ? 'var(--bg-card)' : 'var(--text-muted)',
                    border: selected ? '1.5px solid var(--text-primary)' : '1.5px solid var(--border)',
                  }}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Late-Night Eating</p>
          <div className="flex gap-3">
            {[{ v: true, label: 'Yes' }, { v: false, label: 'No' }].map((o) => {
              const selected = form.lateNightEating === o.v;
              return (
                <button
                  key={o.label} type="button" onClick={() => set('lateNightEating', o.v)}
                  className="rounded-[11px] px-6 py-2.5 text-[13px] font-[700] transition-all"
                  style={{
                    background: selected ? 'var(--text-primary)' : 'var(--bg-subtle)',
                    color: selected ? 'var(--bg-card)' : 'var(--text-muted)',
                    border: selected ? '1.5px solid var(--text-primary)' : '1.5px solid var(--border)',
                  }}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="max-w-sm">
          <SearchableSelect label="Eating Out Frequency" allowCustom={false} value={form.eatingOutFrequency} onChange={(v) => set('eatingOutFrequency', v as NutritionFormData['eatingOutFrequency'])} options={EATING_OUT_OPTIONS} />
        </div>

        <div className="max-w-sm">
          <SearchableSelect label="Weekend Eating Habits" allowCustom={false} value={form.weekendEatingHabits} onChange={(v) => set('weekendEatingHabits', v as NutritionFormData['weekendEatingHabits'])} options={WEEKEND_HABITS_OPTIONS} />
        </div>

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Eating Behaviour Traits</p>
          <MultiSelectChips value={form.eatingBehaviours} onChange={(v) => set('eatingBehaviours', v)} options={EATING_BEHAVIOUR_OPTIONS} />
        </div>

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepMealPatternBehaviour;
