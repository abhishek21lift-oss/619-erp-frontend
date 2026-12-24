'use client';

import Link from 'next/link';
import {
  AlarmClock, BatteryLow, BedDouble, Beer, Building2, CalendarX, Candy,
  Dumbbell, HelpCircle, Pizza, Users, Wind,
} from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import GoalStepCard from './GoalStepCard';
import { indigo, gray } from '@/lib/palette';
import type { BarrierPlan } from '@/lib/goal-plan';
import type { GoalFormData } from './types';

export const CHALLENGE_OPTIONS = [
  { value: 'Poor Diet',             label: 'Poor Diet',             icon: <Pizza size={14} /> },
  { value: 'Lack of Sleep',         label: 'Lack of Sleep',         icon: <BedDouble size={14} /> },
  { value: 'No Time',               label: 'No Time',               icon: <AlarmClock size={14} /> },
  { value: 'Office Work',           label: 'Office Work',           icon: <Building2 size={14} /> },
  { value: 'Alcohol',               label: 'Alcohol',               icon: <Beer size={14} /> },
  { value: 'Sugar Cravings',        label: 'Sugar Cravings',        icon: <Candy size={14} /> },
  { value: 'Lack of Strength',      label: 'Lack of Strength',      icon: <Dumbbell size={14} /> },
  { value: 'Low Stamina',           label: 'Low Stamina',           icon: <Wind size={14} /> },
  { value: 'Motivation',            label: 'Motivation',            icon: <BatteryLow size={14} /> },
  // Was 🏋️, the same picture as 'Lack of Strength' — this one is about other
  // people being present, not about the weight.
  { value: 'Gym Anxiety',           label: 'Gym Anxiety',           icon: <Users size={14} /> },
  { value: 'Inconsistent Routine',  label: 'Inconsistent Routine',  icon: <CalendarX size={14} /> },
];

interface StepChallengesProps {
  form: GoalFormData;
  set: <K extends keyof GoalFormData>(key: K, val: GoalFormData[K]) => void;
  step: number;
  clientId: string;
  /** Where the read-only barrier labels came from: Interview on create, saved goal on edit. */
  snapshotSource: 'interview' | 'goal';
  error?: string;
}

/** The barrier labels snapshotted for this goal (read-only in the wizard). */
export function selectedChallenges(challenges: Pick<GoalFormData, 'biggestChallenges'>): string[] {
  return [...challenges.biggestChallenges];
}

export function StepChallenges({ form, set, step, clientId, snapshotSource, error }: StepChallengesProps) {
  const challenges = selectedChallenges(form);

  const planFor = (challenge: string) => form.barrierPlans.find((p) => p.challenge === challenge)?.plan ?? '';
  const setPlan = (challenge: string, plan: string) => {
    const rest = form.barrierPlans.filter((p) => p.challenge !== challenge);
    const next: BarrierPlan[] = plan ? [...rest, { challenge, plan }] : rest;
    set('barrierPlans', next);
  };

  return (
    <GoalStepCard icon={HelpCircle} title="Challenges & Barriers" step={step}>
      <div className="space-y-7">
        <div>
          <p className="mb-1.5 text-[12px] font-[620] uppercase tracking-wider" style={{ color: gray[500] }}>Biggest Challenge</p>
          <p className="mb-3 text-[12px]" style={{ color: gray[500] }}>
            {snapshotSource === 'goal'
              ? 'Saved with this goal when it was created. Read-only here.'
              : 'From the Client Interview. Read-only here — change it in the Interview.'}
          </p>
          {challenges.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Barriers they named">
              {challenges.map((c) => (
                <li key={c} className="rounded-full px-3 py-1.5 text-[12.5px] font-[700]"
                  style={{ background: gray[100], color: gray[800], border: `1px solid ${gray[200]}` }}>
                  {c}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px]" style={{ color: gray[500] }}>
              No barriers recorded yet. They are captured in the Client Interview.
            </p>
          )}
          <Link href={`/pt-os/interview?client_id=${encodeURIComponent(clientId)}`}
            className="mt-2 inline-block text-[12px] font-[700]" style={{ color: 'var(--brand-lo)' }}>
            Open Client Interview
          </Link>
          {error && <p className="mt-2 text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
        </div>

        {/* A named barrier with no plan is the same plan as last time. One
            line per challenge, optional — but if it is written, it is saved. */}
        {challenges.length > 0 && (
          <div className="rounded-[18px] p-5" style={{ background: gray[50], border: `1px solid ${gray[200]}` }}>
            <div className="mb-4">
              <p className="text-[13px] font-[760]" style={{ color: gray[800] }}>Mitigation plan</p>
              <p className="text-[12px] mt-1" style={{ color: gray[500] }}>
                What will the client actually do when this gets in the way? One line each.
              </p>
            </div>
            <div className="space-y-4">
              {challenges.map((c) => (
                <div key={c}>
                  {/* The challenge name is a heading, not a <label>: the field
                      below already has its own accessible name, and a label
                      pointing at an id that does not exist names nothing. */}
                  <p className="mb-1.5 text-[12px] font-[700]" style={{ color: indigo[700] }}>{c}</p>
                  <FloatInput
                    label="" ariaLabel={`Plan for ${c}`} maxLength={300}
                    value={planFor(c)} onChange={(v) => setPlan(c, v)}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </GoalStepCard>
  );
}

export default StepChallenges;
