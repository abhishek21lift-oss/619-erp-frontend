'use client';

import { useMemo } from 'react';
import { Heart } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import MultiSelectChips from '@/components/pt-os/MultiSelectChips';
import { assessProtein } from '@/lib/nutrition-calculations';
import type { NutritionFormData } from './types';
import { stepLabel } from './types';

export const FAVOURITE_FOOD_OPTIONS = [
  'Chicken', 'Eggs', 'Paneer', 'Fish', 'Dal', 'Curd', 'Peanut Butter', 'Fruits', 'Oats', 'Dry Fruits',
  'Vegetables', 'Rice', 'Roti', 'Nuts', 'Cheese', 'Yogurt', 'Sweets', 'Bread',
];

interface StepFavouriteFoodsProps {
  form: NutritionFormData;
  set: <K extends keyof NutritionFormData>(key: K, val: NutritionFormData[K]) => void;
  error?: string;
}

export function StepFavouriteFoods({ form, set, error }: StepFavouriteFoodsProps) {
  const protein = useMemo(() => assessProtein(form.favouriteFoods, form.takesSupplements, form.supplements), [form.favouriteFoods, form.takesSupplements, form.supplements]);

  return (
    <div>
      <div className="flex items-start gap-4 mb-7">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <Heart size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Favourite Foods</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('favouriteFoods')}</p>
        </div>
      </div>

      <MultiSelectChips value={form.favouriteFoods} onChange={(v) => set('favouriteFoods', v)} options={FAVOURITE_FOOD_OPTIONS} />
      <div className="mt-4 max-w-sm">
        <FloatInput label="Other favourites (comma-separated)" maxLength={500} value={form.favouriteFoodOther} onChange={(v) => set('favouriteFoodOther', v)} />
      </div>

      {form.favouriteFoods.length > 0 && (
        <div className="mt-6 flex items-center gap-3 rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)' }}>
          <span className="rounded-full px-3 py-1 text-[12px] font-[700]" style={{ background: 'rgb(var(--rgb-amber-500) / 0.12)', color: 'var(--amber-600)' }}>
            {protein.assessment} Protein
          </span>
          <span className="text-[12.5px] font-[600] text-[color:var(--text-muted)]">Preference-based estimate, score {protein.score}</span>
        </div>
      )}

      {error && <p className="mt-3 text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepFavouriteFoods;
