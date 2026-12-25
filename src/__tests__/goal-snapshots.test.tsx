// Goal snapshots are evidence, not a second form.
//
// Motivation reason and barriers come from the Client Interview when a goal
// is created; editing a goal keeps what was saved. Mitigation plans, scores
// and readiness remain Goal-owned. The wizard shows the snapshot read-only and
// never sends motivation_reason / biggest_challenges back (PATCH refuses them).

import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { readApp } from '@/__tests__/helpers/app-routes';
import { formFromGoalRow, snapshotFromInterview } from '@/components/pt-os/goal-assessment/form-from-row';
import { initGoalForm } from '@/components/pt-os/goal-assessment/types';
import StepChallenges from '@/components/pt-os/goal-assessment/StepChallenges';
import StepMotivationCommitment from '@/components/pt-os/goal-assessment/StepMotivationCommitment';

const src = (rel: string) => fs.readFileSync(path.join(process.cwd(), 'src', rel), 'utf8');

describe('goal snapshots read from the Client Interview', () => {
  it('maps challenge keys and the other detail to readable labels', () => {
    expect(snapshotFromInterview({
      motivation: '  Keep up with my kids  ',
      training_challenges: ['time', 'gym_access', 'other'],
      challenge_other: 'Night-shift eating',
    })).toEqual({
      motivationReason: 'Keep up with my kids',
      barriers: ['Time', 'Gym access', 'Night-shift eating'],
    });
  });

  it('shows Other when the client chose it without detail, and nothing without an interview', () => {
    expect(snapshotFromInterview({ training_challenges: ['other'] }).barriers).toEqual(['Other']);
    expect(snapshotFromInterview(null)).toEqual({ motivationReason: '', barriers: [] });
  });
});

describe('editing a goal keeps saved barrier snapshots and their plans', () => {
  it('survives labels outside the old chip vocabulary', () => {
    const form = formFromGoalRow({
      motivation_reason: 'Family history',
      biggest_challenges: ['No Time', 'Childcare'],
      routine_blueprint: {
        coaching: {
          barrier_plans: [
            { challenge: 'No Time', plan: 'Two walks' },
            { challenge: 'Childcare', plan: 'Evening slot' },
          ],
        },
      },
    });
    expect(form.motivationReason).toBe('Family history');
    expect(form.biggestChallenges).toEqual(['No Time', 'Childcare']);
    expect(form.barrierPlans).toEqual([
      { challenge: 'No Time', plan: 'Two walks' },
      { challenge: 'Childcare', plan: 'Evening slot' },
    ]);
  });

  it('maps canonical Interview keys saved by a new goal and keeps their plans', () => {
    const form = formFromGoalRow({
      biggest_challenges: ['time', 'gym_access'],
      routine_blueprint: {
        coaching: { barrier_plans: [{ challenge: 'Time', plan: 'Lunch walk' }] },
      },
    });
    expect(form.biggestChallenges).toEqual(['Time', 'Gym access']);
    expect(form.barrierPlans).toEqual([
      { challenge: 'Time', plan: 'Lunch walk' },
      { challenge: 'Gym access', plan: '' },
    ]);
  });
});

describe('the goal wizard reads snapshots and never writes them', () => {
  const page = readApp('pt-os', 'goals', 'page.tsx');

  it('omits the create-only snapshot keys from the save payload', () => {
    expect(page).not.toContain('motivation_reason:');
    expect(page).not.toContain('biggest_challenges:');
    expect(page).toContain('if (!goalId && latestWeight == null)');
    expect(page).toContain('if (!goalId && latestBodyFat == null)');
  });

  it('renders the motivation reason and barriers read-only', () => {
    const form: ReturnType<typeof initGoalForm> = {
      ...initGoalForm(),
      motivationReason: 'Keep up with my kids',
      biggestChallenges: ['Time', 'Gym access'],
      barrierPlans: [{ challenge: 'Time', plan: 'Lunch walk' }],
    };
    const set = vi.fn();

    const motivation = render(
      <StepMotivationCommitment form={form} set={set} step={7} clientId="c1" snapshotSource="interview" />,
    );
    expect(screen.getByText('Keep up with my kids')).toBeTruthy();
    expect(screen.queryByDisplayValue('Keep up with my kids')).toBeNull();
    expect(set).not.toHaveBeenCalled();
    motivation.unmount();

    const challenges = render(
      <StepChallenges form={form} set={set} step={8} clientId="c1" snapshotSource="interview" />,
    );
    expect(screen.getAllByText('Time').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Gym access').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Other' })).toBeNull();
    expect(src('components/pt-os/goal-assessment/StepChallenges.tsx')).not.toContain("set('biggestChallenges'");
    expect(src('components/pt-os/goal-assessment/StepMotivationCommitment.tsx')).not.toContain("set('motivationReason'");
    challenges.unmount();
  });
});
