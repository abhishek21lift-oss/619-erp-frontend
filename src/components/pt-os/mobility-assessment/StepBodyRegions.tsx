'use client';

import { Move } from 'lucide-react';
import { Slider } from '@/components/ui';
import type { MobilityFormData } from './types';

interface StepBodyRegionsProps {
  form: MobilityFormData;
  set: <K extends keyof MobilityFormData>(key: K, val: MobilityFormData[K]) => void;
}

export function StepBodyRegions({ form, set }: StepBodyRegionsProps) {
  const updateRegion = (index: number, patch: Partial<MobilityFormData['bodyRegions'][number]>) => {
    const next = [...form.bodyRegions];
    next[index] = { ...next[index], ...patch };
    set('bodyRegions', next);
  };

  return (
    <div className="space-y-7">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <Move size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Body Regions</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">Step 1 of 3 — rate range of motion for each region, 1 (very restricted) to 5 (excellent). Mark pain felt today here; injury history lives on the PAR-Q.</p>
        </div>
      </div>

      <div className="space-y-6">
        {form.bodyRegions.map((r, i) => (
          <div key={r.region} className="rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)' }}>
            <Slider
              label={r.region} value={r.score ?? 3} min={1} max={5} unset={r.score == null}
              onChange={(v) => updateRegion(i, { score: v })}
              scaleLabels={['1 · Restricted', '5 · Excellent']}
            />
            <div className="mt-3 flex flex-wrap gap-4">
              <ToggleField label="Pain?" value={r.pain ?? false} onChange={(v) => updateRegion(i, { pain: v })} />
              <ToggleField label="Restriction?" value={r.restriction ?? false} onChange={(v) => updateRegion(i, { restriction: v })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ToggleFieldProps { label: string; value: boolean; onChange: (v: boolean) => void; }
function ToggleField({ label, value, onChange }: ToggleFieldProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[12px] font-[620] text-[color:var(--text-muted)]">{label}</span>
      <div className="flex gap-1.5">
        {[{ v: true, label: 'Yes' }, { v: false, label: 'No' }].map((o) => {
          const selected = value === o.v;
          return (
            <button
              key={o.label} type="button" onClick={() => onChange(o.v)}
              className="rounded-[8px] px-2.5 py-1 text-[12px] font-[700] transition-all"
              style={{
                background: selected ? (o.v ? 'var(--red-600)' : 'var(--text-primary)') : 'var(--bg-subtle)',
                color: selected ? 'var(--bg-card)' : 'var(--text-muted)',
                border: selected ? 'none' : '1.5px solid var(--border)',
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

export default StepBodyRegions;
