'use client';

import { useMemo } from 'react';
import { Activity } from 'lucide-react';
import DigestiveIssuesChecklist from './DigestiveIssuesChecklist';
import { calcDigestiveHealthScore } from '@/lib/nutrition-calculations';
import type { NutritionFormData } from './types';
import { stepLabel } from './types';

interface StepDigestiveHealthProps {
  form: NutritionFormData;
  set: <K extends keyof NutritionFormData>(key: K, val: NutritionFormData[K]) => void;
}

export function StepDigestiveHealth({ form, set }: StepDigestiveHealthProps) {
  const score = useMemo(() => calcDigestiveHealthScore(form.digestiveIssues), [form.digestiveIssues]);
  const noIssues = form.digestiveIssues != null && form.digestiveIssues.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <Activity size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Digestive Health</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('digestiveHealth')} — select any recurring issues.</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => set('digestiveIssues', [])}
        className="rounded-[11px] px-4 py-2.5 text-[13px] font-[700] transition-all"
        style={{
          background: noIssues ? 'var(--text-primary)' : 'var(--bg-subtle)',
          color: noIssues ? 'var(--bg-card)' : 'var(--text-muted)',
          border: noIssues ? '1.5px solid var(--text-primary)' : '1.5px solid var(--border)',
        }}
      >
        No Issues
      </button>

      <DigestiveIssuesChecklist value={form.digestiveIssues ?? []} onChange={(v) => set('digestiveIssues', v)} />

      <div className="flex items-center gap-3 rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)' }}>
        <span className="text-[12.5px] font-[600] text-[color:var(--text-muted)]">Digestive Health Score</span>
        <span className="text-[16px] font-[800]" style={{ color: score == null ? 'var(--text-muted)' : score >= 70 ? 'var(--emerald-600)' : score >= 50 ? 'var(--amber-600)' : 'var(--red-600)' }}>{score ?? '—'}</span>
      </div>
    </div>
  );
}

export default StepDigestiveHealth;
