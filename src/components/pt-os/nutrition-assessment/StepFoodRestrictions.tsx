'use client';

import { ShieldAlert } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import MultiSelectChips from '@/components/pt-os/MultiSelectChips';
import SearchableSelect from '@/components/pt-os/SearchableSelect';
import type { NutritionFormData } from './types';
import { stepLabel } from './types';

export const FOOD_ALLERGY_OPTIONS = [
  'Peanuts', 'Tree Nuts', 'Dairy', 'Gluten', 'Soy', 'Shellfish', 'Eggs', 'Fish', 'Sesame', 'None',
];

export const FOODS_TO_AVOID_OPTIONS = [
  'Sugar', 'Soft Drinks', 'Fried Food', 'Fast Food', 'Bakery', 'Processed Food', 'Red Meat', 'Spicy Food', 'Dairy',
];

const AVOID_REASON_OPTIONS = [
  { value: 'medical', label: 'Medical' },
  { value: 'religious', label: 'Religious' },
  { value: 'personal_preference', label: 'Personal Preference' },
  { value: 'taste', label: 'Taste' },
  { value: 'digestive_issue', label: 'Digestive Issue' },
];

interface StepFoodRestrictionsProps {
  form: NutritionFormData;
  set: <K extends keyof NutritionFormData>(key: K, val: NutritionFormData[K]) => void;
  error?: string;
}

export function StepFoodRestrictions({ form, set, error }: StepFoodRestrictionsProps) {
  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
            <ShieldAlert size={20} color="var(--indigo-300)" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Food Restrictions</h2>
            <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('foodRestrictions')}</p>
          </div>
        </div>

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Food Allergies</p>
          <MultiSelectChips value={form.foodAllergies} onChange={(v) => set('foodAllergies', v)} options={FOOD_ALLERGY_OPTIONS} />
          <div className="mt-3 max-w-sm">
            <FloatInput label="Other allergies (comma-separated)" maxLength={500} value={form.foodAllergyOther} onChange={(v) => set('foodAllergyOther', v)} />
          </div>
        </div>

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Foods to Avoid</p>
          <MultiSelectChips value={form.foodsToAvoid} onChange={(v) => set('foodsToAvoid', v)} options={FOODS_TO_AVOID_OPTIONS} />
          <div className="mt-3 max-w-sm">
            <FloatInput label="Other foods to avoid (comma-separated)" maxLength={500} value={form.foodsToAvoidOther} onChange={(v) => set('foodsToAvoidOther', v)} />
          </div>
        </div>

        {(form.foodsToAvoid.length > 0 || form.foodsToAvoidOther.trim()) && (
          <div className="max-w-sm">
            <SearchableSelect
              label="Reason" allowCustom={false}
              value={form.foodsToAvoidReason}
              onChange={(v) => set('foodsToAvoidReason', v as NutritionFormData['foodsToAvoidReason'])}
              options={AVOID_REASON_OPTIONS}
            />
          </div>
        )}

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepFoodRestrictions;
