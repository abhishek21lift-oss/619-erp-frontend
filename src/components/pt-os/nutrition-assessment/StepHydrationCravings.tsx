'use client';

import { useMemo } from 'react';
import { GlassWater } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import MultiSelectChips from '@/components/pt-os/MultiSelectChips';
import { calcDailyFluidIntake, calcHydrationScore } from '@/lib/nutrition-calculations';
import type { NutritionFormData } from './types';
import { n, stepLabel } from './types';
import type { CravingFrequency } from '@/lib/nutrition-calculations';

const QUICK_VALUES = [1, 2, 3, 4, 5];

const CRAVING_OPTIONS = ['Sweet', 'Salty', 'Spicy', 'Fried Food', 'Fast Food', 'Chocolate', 'Dairy', 'No Cravings'];

const CRAVING_FREQUENCY_OPTIONS: { value: CravingFrequency; label: string }[] = [
  { value: 'rare', label: 'Rare' }, { value: 'sometimes', label: 'Sometimes' }, { value: 'daily', label: 'Daily' },
];

const CATEGORY_STYLE: Record<string, { bg: string; color: string }> = {
  Low: { bg: 'rgb(var(--rgb-red-500) / 0.14)', color: 'var(--red-600)' },
  Moderate: { bg: 'rgb(var(--rgb-amber-500) / 0.14)', color: 'var(--amber-500)' },
  Optimal: { bg: 'rgb(var(--rgb-amber-500) / 0.12)', color: 'var(--amber-600)' },
  Excellent: { bg: 'rgb(var(--rgb-emerald-500) / 0.12)', color: 'var(--emerald-600)' },
};

function hydrationLabel(score: number | null): string | null {
  if (score == null) return null;
  if (score < 40) return 'Low';
  if (score < 70) return 'Moderate';
  if (score < 95) return 'Optimal';
  return 'Excellent';
}

interface StepHydrationCravingsProps {
  form: NutritionFormData;
  set: <K extends keyof NutritionFormData>(key: K, val: NutritionFormData[K]) => void;
  error?: string;
}

export function StepHydrationCravings({ form, set, error }: StepHydrationCravingsProps) {
  const liters = n(form.waterIntakeLiters);
  const dailyFluidIntake = useMemo(
    () => calcDailyFluidIntake(liters, n(form.teaCupsPerDay), n(form.coffeeCupsPerDay), n(form.softDrinksPerDay), n(form.juicesPerDay)),
    [liters, form.teaCupsPerDay, form.coffeeCupsPerDay, form.softDrinksPerDay, form.juicesPerDay]
  );
  // Alcohol quantity is asked in Lifestyle; the server applies it.
  const hydrationScore = useMemo(() => calcHydrationScore(liters, n(form.softDrinksPerDay), null), [liters, form.softDrinksPerDay]);
  const label = hydrationLabel(hydrationScore);
  const badge = label ? CATEGORY_STYLE[label] : null;

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
            <GlassWater size={20} color="var(--indigo-300)" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Hydration &amp; Cravings</h2>
            <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('hydrationCravings')}</p>
          </div>
        </div>

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Water Intake (L)</p>
          <div className="mb-3 flex gap-2">
            {QUICK_VALUES.map((v) => {
              const selected = liters === v;
              return (
                <button
                  key={v} type="button"
                  onClick={() => set('waterIntakeLiters', String(v))}
                  className="rounded-[11px] px-4 py-2.5 text-[13px] font-[700] transition-all"
                  style={{
                    background: selected ? 'var(--text-primary)' : 'var(--bg-subtle)',
                    color: selected ? 'var(--bg-card)' : 'var(--text-muted)',
                    border: selected ? '1.5px solid var(--text-primary)' : '1.5px solid var(--border)',
                  }}
                >
                  {v} L
                </button>
              );
            })}
          </div>
          <div className="max-w-[200px]">
            <FloatInput label="Or enter exactly (L)" numeric="decimal" value={form.waterIntakeLiters} onChange={(v) => set('waterIntakeLiters', v)} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <FloatInput label="Tea (cups/day)" numeric="decimal" value={form.teaCupsPerDay} onChange={(v) => set('teaCupsPerDay', v)} />
          <FloatInput label="Coffee (cups/day)" numeric="decimal" value={form.coffeeCupsPerDay} onChange={(v) => set('coffeeCupsPerDay', v)} />
          <FloatInput label="Soft Drinks/day" numeric="decimal" value={form.softDrinksPerDay} onChange={(v) => set('softDrinksPerDay', v)} />
          <FloatInput label="Juices/day" numeric="decimal" value={form.juicesPerDay} onChange={(v) => set('juicesPerDay', v)} />
        </div>

        {(dailyFluidIntake != null || label) && (
          <div className="flex flex-wrap items-center gap-3 rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)' }}>
            {dailyFluidIntake != null && <span className="text-[12.5px] font-[600] text-[color:var(--text-muted)]">Daily Fluid Intake ≈ <strong className="text-[color:var(--text-secondary)]">{dailyFluidIntake} L</strong></span>}
            {label && badge && (
              <span className="rounded-full px-3 py-1 text-[12px] font-[700]" style={{ background: badge.bg, color: badge.color }}>
                {label} Hydration
              </span>
            )}
          </div>
        )}

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Cravings</p>
          <MultiSelectChips value={form.cravings} onChange={(v) => set('cravings', v)} options={CRAVING_OPTIONS} />
        </div>

        <div>
          <p className="mb-2 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Craving Frequency</p>
          <div className="flex gap-2">
            {CRAVING_FREQUENCY_OPTIONS.map((o) => {
              const selected = form.cravingFrequency === o.value;
              return (
                <button
                  key={o.value} type="button" onClick={() => set('cravingFrequency', o.value)}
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

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepHydrationCravings;
