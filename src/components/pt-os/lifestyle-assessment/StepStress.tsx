'use client';

import { Brain } from 'lucide-react';
import { Slider } from '@/components/ui';
import { calcStressScore, STRESS_MANAGEMENT_OPTIONS } from '@/lib/lifestyle-calculations';
import type { StressManagementTechnique } from '@/lib/lifestyle-calculations';
import type { LifestyleFormData } from './types';
import { n, stepLabel } from './types';

function stressEmoji(level: number): string {
  if (level <= 2) return '😌';
  if (level <= 4) return '🙂';
  if (level <= 6) return '😐';
  if (level <= 8) return '😟';
  return '😫';
}
function stressLabel(level: number): string {
  if (level <= 2) return 'Very Low';
  if (level <= 4) return 'Low';
  if (level <= 6) return 'Moderate';
  if (level <= 8) return 'High';
  return 'Very High';
}

interface StepStressProps {
  form: LifestyleFormData;
  set: <K extends keyof LifestyleFormData>(key: K, val: LifestyleFormData[K]) => void;
}

export function StepStress({ form, set }: StepStressProps) {
  const answered = n(form.stressLevel);
  const level = answered ?? 5;
  const score = answered == null ? null : calcStressScore(level);
  const mentalHealth = n(form.mentalHealthPerception);

  const toggleTechnique = (value: StressManagementTechnique) => {
    const current = form.stressManagementTechniques;
    if (value === 'none') {
      set('stressManagementTechniques', current.includes('none') ? [] : ['none']);
      return;
    }
    const withoutNone = current.filter((k) => k !== 'none');
    set('stressManagementTechniques', withoutNone.includes(value)
      ? withoutNone.filter((k) => k !== value)
      : [...withoutNone, value]);
  };

  return (
    <div>
      <div className="flex items-start gap-4 mb-7">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <Brain size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Stress Level</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('stress')} — how stressed does this client feel day to day?</p>
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <p className="text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Stress Level</p>
        <span className="text-[26px]">{stressEmoji(level)}</span>
      </div>
      <Slider label="" ariaLabel="Stress Level" value={level} min={1} max={10} unset={answered == null} onChange={(v) => set('stressLevel', String(v))}
        scaleLabels={['😌 Very Low', '😐 Moderate', '😫 Very High']} />

      <div className="mt-6 flex items-center gap-3 rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)' }}>
        <span className="rounded-full px-3 py-1 text-[12px] font-[700]" style={{ background: 'rgb(var(--rgb-amber-500) / 0.12)', color: 'var(--amber-600)' }}>
          {stressLabel(level)}
        </span>
        {score != null && <span className="text-[12.5px] font-[600] text-[color:var(--text-muted)]">Stress score {score}</span>}
      </div>

      <div className="mt-7">
        <Slider
          label="Mental Health Perception"
          value={mentalHealth ?? 5}
          unset={mentalHealth == null}
          min={1}
          max={10}
          onChange={(v) => set('mentalHealthPerception', String(v))}
          scaleLabels={['1 · Very poor', '10 · Excellent']}
        />
      </div>

      <div className="mt-6">
        <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Stress Management Techniques</p>
        <div role="group" aria-label="Stress management techniques" className="flex flex-wrap gap-2">
          {STRESS_MANAGEMENT_OPTIONS.map((o) => {
            const selected = form.stressManagementTechniques.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleTechnique(o.value)}
                className="rounded-[11px] px-4 py-2.5 text-[13px] font-[700] transition-all"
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

      <p className="mt-5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
        Optional — skip either question if the client prefers not to answer.
      </p>
    </div>
  );
}

export default StepStress;
