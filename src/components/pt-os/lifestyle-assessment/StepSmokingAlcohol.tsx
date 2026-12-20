'use client';

import { Cigarette, Wine } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import { stepLabel } from './types';
import type { LifestyleFormData } from './types';

const SMOKING_OPTIONS: { value: LifestyleFormData['smokingStatus']; label: string; icon: string }[] = [
  { value: 'never', label: 'Never', icon: '🚭' },
  { value: 'occasionally', label: 'Occasionally', icon: '🚬' },
  { value: 'daily', label: 'Daily', icon: '🚬' },
  { value: 'former', label: 'Former Smoker', icon: '🚬' },
];

const ALCOHOL_OPTIONS: { value: LifestyleFormData['alcoholStatus']; label: string; icon: string }[] = [
  { value: 'never', label: 'Never', icon: '🍷' },
  { value: 'occasionally', label: 'Occasionally', icon: '🍺' },
  { value: 'weekly', label: 'Weekly', icon: '🍻' },
  { value: 'frequently', label: 'Frequently', icon: '🥃' },
];

interface StepSmokingAlcoholProps {
  form: LifestyleFormData;
  set: <K extends keyof LifestyleFormData>(key: K, val: LifestyleFormData[K]) => void;
  error?: string;
}

export function StepSmokingAlcohol({ form, set, error }: StepSmokingAlcoholProps) {
  const smokes = form.smokingStatus && form.smokingStatus !== 'never';
  const drinks = form.alcoholStatus && form.alcoholStatus !== 'never';

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
            <Cigarette size={20} color="var(--indigo-300)" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Smoking &amp; Alcohol</h2>
            <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('smokingAlcohol')} — habits that affect recovery and risk.</p>
          </div>
        </div>

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Smoking</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {SMOKING_OPTIONS.map((o) => {
              const selected = form.smokingStatus === o.value;
              return (
                <button
                  key={o.value} type="button"
                  onClick={() => {
                    set('smokingStatus', o.value);
                    // A count for a habit the client does not have is left over
                    // from an earlier answer, and used to be saved beside "Never".
                    if (o.value === 'never') { set('cigarettesPerDay', ''); set('yearsSmoking', ''); }
                  }}
                  className="flex flex-col items-center gap-2 rounded-[16px] px-3 py-4 text-center transition-all duration-200"
                  style={{
                    background: selected ? 'rgb(var(--rgb-brand) / 0.06)' : 'var(--bg-subtle)',
                    border: selected ? '2px solid var(--brand)' : '2px solid var(--border)',
                    boxShadow: selected ? '0 4px 16px rgb(var(--rgb-brand) / 0.18)' : 'none',
                  }}
                >
                  <span className="text-[20px]">{o.icon}</span>
                  <span className="text-[12px] font-[700]" style={{ color: selected ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{o.label}</span>
                </button>
              );
            })}
          </div>
          {smokes && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FloatInput label="Cigarettes Per Day" numeric="integer" value={form.cigarettesPerDay} onChange={(v) => set('cigarettesPerDay', v)} />
              <FloatInput label="Years of Smoking" numeric="integer" value={form.yearsSmoking} onChange={(v) => set('yearsSmoking', v)} />
            </div>
          )}
        </div>

        <div>
          <div className="mb-3 flex items-center gap-2">
            <Wine size={14} style={{ color: 'var(--text-muted)' }} />
            <p className="text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Alcohol</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {ALCOHOL_OPTIONS.map((o) => {
              const selected = form.alcoholStatus === o.value;
              return (
                <button
                  key={o.value} type="button"
                  onClick={() => {
                    set('alcoholStatus', o.value);
                    if (o.value === 'never') set('drinksPerWeek', '');
                  }}
                  className="flex flex-col items-center gap-2 rounded-[16px] px-3 py-4 text-center transition-all duration-200"
                  style={{
                    background: selected ? 'rgb(var(--rgb-brand) / 0.06)' : 'var(--bg-subtle)',
                    border: selected ? '2px solid var(--brand)' : '2px solid var(--border)',
                    boxShadow: selected ? '0 4px 16px rgb(var(--rgb-brand) / 0.18)' : 'none',
                  }}
                >
                  <span className="text-[20px]">{o.icon}</span>
                  <span className="text-[12px] font-[700]" style={{ color: selected ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{o.label}</span>
                </button>
              );
            })}
          </div>
          {drinks && (
            <div className="mt-4 max-w-[220px]">
              <FloatInput label="Drinks Per Week" numeric="integer" value={form.drinksPerWeek} onChange={(v) => set('drinksPerWeek', v)} />
            </div>
          )}
        </div>

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepSmokingAlcohol;
