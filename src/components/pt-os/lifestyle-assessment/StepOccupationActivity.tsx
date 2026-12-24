'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Briefcase } from 'lucide-react';
import { classifyActivity } from '@/lib/lifestyle-calculations';
import { stepLabel } from './types';
import type { LifestyleFormData } from './types';
import type { DailyStepsBracket, OccupationType } from '@/lib/lifestyle-calculations';

const OCCUPATION_LABEL: Record<string, string> = {
  desk_job: 'Desk Job',
  active_job: 'Active Job',
  physical_labor: 'Physical Labor',
  student: 'Student',
  homemaker: 'Homemaker',
  driver: 'Driver',
  healthcare: 'Healthcare',
  police: 'Police',
  fitness_professional: 'Fitness Professional',
  retired: 'Retired',
  other: 'Other',
};

const EXPERIENCE_LABEL: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  athlete: 'Athlete',
};

const STEPS_BRACKETS: { value: DailyStepsBracket; label: string }[] = [
  { value: '<3000', label: '<3,000' },
  { value: '3000_5000', label: '3,000–5,000' },
  { value: '5000_8000', label: '5,000–8,000' },
  { value: '8000_10000', label: '8,000–10,000' },
  { value: '10000_plus', label: '10,000+' },
];

interface StepOccupationActivityProps {
  form: LifestyleFormData;
  set: <K extends keyof LifestyleFormData>(key: K, val: LifestyleFormData[K]) => void;
  error?: string;
  clientId: string;
  /** Effective occupation for activity scoring: latest Interview answer, else the saved snapshot. */
  occupation: string | null;
  occupationSource: 'interview' | 'snapshot' | null;
  /** The programme level recorded at PT Enrolment; read-only here. */
  enrolmentLevel: string | null;
}

export function StepOccupationActivity({
  form, set, error, clientId, occupation, occupationSource, enrolmentLevel,
}: StepOccupationActivityProps) {
  const { level, score } = useMemo(
    () => classifyActivity(form.dailyStepsBracket || null, (occupation || null) as OccupationType | null),
    [form.dailyStepsBracket, occupation],
  );

  const occupationLabel = occupation ? (OCCUPATION_LABEL[occupation] ?? occupation) : 'Not recorded yet';
  const occupationHint = occupationSource === 'interview'
    ? 'From the Client Interview. Read-only here; activity scoring uses this answer.'
    : occupationSource === 'snapshot'
      ? 'Saved with this assessment. Read-only here; activity scoring uses this answer.'
      : 'Record it in the Client Interview and it will fill in here.';
  const enrolmentLabel = enrolmentLevel ? (EXPERIENCE_LABEL[enrolmentLevel] ?? enrolmentLevel) : 'Not recorded yet';

  return (
    <div className="space-y-7">
      <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
            <Briefcase size={20} color="var(--indigo-300)" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Occupation &amp; Activity</h2>
            <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel('occupationActivity')} — daily movement, at work and on foot.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <p className="text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Occupation</p>
            <p className="mt-1 text-[15px] font-[760]" style={{ color: 'var(--text-primary)' }}>{occupationLabel}</p>
            <p className="mt-1 text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>{occupationHint}</p>
            <Link
              href={`/pt-os/interview?client_id=${clientId}`}
              className="mt-2 inline-block text-[12px] font-[700]"
              style={{ color: 'var(--brand-lo)' }}
            >
              Open Client Interview
            </Link>
          </div>
          <div className="rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <p className="text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Current Training Level</p>
            <p className="mt-1 text-[15px] font-[760]" style={{ color: 'var(--text-primary)' }}>{enrolmentLabel}</p>
            <p className="mt-1 text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              From PT Enrolment. Read-only here.
            </p>
          </div>
        </div>

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Daily Steps</p>
          <div className="flex flex-wrap gap-2">
            {STEPS_BRACKETS.map((s) => {
              const selected = form.dailyStepsBracket === s.value;
              return (
                <button
                  key={s.value} type="button"
                  onClick={() => set('dailyStepsBracket', s.value)}
                  className="rounded-[11px] px-4 py-2.5 text-[13px] font-[700] transition-all"
                  style={{
                    background: selected ? 'var(--text-primary)' : 'var(--bg-subtle)',
                    color: selected ? 'var(--bg-card)' : 'var(--text-muted)',
                    border: selected ? '1.5px solid var(--text-primary)' : '1.5px solid var(--border)',
                  }}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}

        {level && (
          <div className="flex items-center gap-3 rounded-[16px] p-4" style={{ background: 'var(--bg-subtle)' }}>
            <span className="rounded-full px-3 py-1 text-[12px] font-[700]" style={{ background: 'rgb(var(--rgb-amber-500) / 0.12)', color: 'var(--amber-600)' }}>
              {level}
            </span>
            {score != null && <span className="text-[12.5px] font-[600] text-[color:var(--text-muted)]">Activity score {score}</span>}
          </div>
        )}
    </div>
  );
}

export default StepOccupationActivity;
