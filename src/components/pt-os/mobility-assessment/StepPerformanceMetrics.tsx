'use client';

import { Gauge } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import type { MobilityFormData } from './types';

interface StepPerformanceMetricsProps {
  form: MobilityFormData;
  set: <K extends keyof MobilityFormData>(key: K, val: MobilityFormData[K]) => void;
}

export function StepPerformanceMetrics({ form, set }: StepPerformanceMetricsProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <Gauge size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Performance Metrics</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">Step 3 of 3 — optional power, speed &amp; balance tests. Resting heart rate and blood pressure already live in Fitness Testing, so they aren&apos;t re-asked here.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FloatInput label="Grip Strength (kg)" numeric="decimal" value={form.gripStrengthKg} onChange={(v) => set('gripStrengthKg', v)} />
        <FloatInput label="Vertical Jump (cm)" numeric="decimal" value={form.verticalJumpCm} onChange={(v) => set('verticalJumpCm', v)} />
        <FloatInput label="Balance Test (seconds)" numeric="integer" value={form.balanceTestSeconds} onChange={(v) => set('balanceTestSeconds', v)} />
        <FloatInput label="Reaction Time (ms)" numeric="decimal" value={form.reactionTimeMs} onChange={(v) => set('reactionTimeMs', v)} />
      </div>

      {/* Sit & Reach moved to Fitness Testing. An older assessment that
          recorded one shows it here, and it can be cleared. */}
      {form.sitReachCm && (
        <div className="flex items-center justify-between gap-3 rounded-[14px] px-4 py-3" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
          <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            Sit &amp; Reach (older record): <b style={{ color: 'var(--text-primary)' }}>{form.sitReachCm} cm</b> — now measured in Fitness Testing.
          </p>
          <button type="button" onClick={() => set('sitReachCm', '')} className="rounded-full px-3 py-1.5 text-[12px] font-[700]"
            style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
            Clear
          </button>
        </div>
      )}

      <FloatInput label="Performance Notes" multiline autoGrow maxLength={2000} value={form.performanceNotes} onChange={(v) => set('performanceNotes', v)} />
    </div>
  );
}

export default StepPerformanceMetrics;
