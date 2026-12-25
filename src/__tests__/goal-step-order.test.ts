// The goal wizard follows K11's serial: client's goal → SMART → time horizons
// → screening snapshots → availability → lifestyle.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { STEPS } from '@/components/pt-os/goal-assessment/types';
import { srcPath } from '@/__tests__/helpers/app-routes';

describe('goal wizard follows the K11 serial', () => {
  it('orders the ten steps by the K11 sequence', () => {
    expect(STEPS.map((s) => s.key)).toEqual([
      'primaryGoal', 'smartGoal', 'measureTarget', 'priority', 'deadline',
      'milestones', 'motivation', 'challenges', 'schedule', 'lifestyle',
    ]);
  });

  it('renders and validates each step at its new position', () => {
    const src = readFileSync(srcPath('app', 'pt-os', 'goals', 'page.tsx'), 'utf8');
    expect(src).toMatch(/step === 4 && <StepPriority/);
    expect(src).toMatch(/step === 5 && <StepDeadline/);
    expect(src).toMatch(/step === 6 && <StepMilestones/);
    expect(src).toMatch(/step === 7 && \(/);
    expect(src).toMatch(/step === 8 && \(/);
    expect(src).toMatch(/step === 9 && <StepSchedule/);
    expect(src).toMatch(/step === 10 && <StepLifestyle/);
    expect(src).toMatch(/id === 4 && !form\.priorityGoal/);
    expect(src).toMatch(/id === 5 && !form\.targetDate/);
    expect(src).toMatch(/id === 6\) \{/);
    expect(src).toMatch(/id === 8\) \{/);
    expect(src).toMatch(/id === 9\) \{/);
  });
});
