// A blank workout experience level is not proof the client is trained, so the
// strength step warns before any maximal 1RM test. A recorded level other than
// beginner shows no experience warning.
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import StepStrength from '@/components/pt-os/fitness-testing/StepStrength';
import { initAssessmentForm } from '@/components/pt-os/fitness-testing/types';

vi.mock('@/components/pt-os/SearchableSelect', () => ({ default: () => <div /> }));

const form = {
  ...initAssessmentForm(),
  weight: '80',
  strengthExercise: 'Bench Press' as const,
  strengthMode: 'direct' as const,
  strengthDirect1RM: '80',
};

describe('StepStrength — missing workout experience level', () => {
  it('warns when the experience level is not recorded', () => {
    render(
      <StepStrength form={form} set={() => {}} gender="Male" age={30} experienceMissing />,
    );
    expect(screen.getByText(/workout experience level is not recorded/i)).toBeTruthy();
    expect(screen.getByText(/beginners should not undergo an initial maximal 1RM test/i)).toBeTruthy();
  });

  it('shows no experience warning when the level is recorded', () => {
    render(
      <StepStrength form={form} set={() => {}} gender="Male" age={30} experienceMissing={false} />,
    );
    expect(screen.queryByText(/workout experience level is not recorded/i)).toBeNull();
  });
});
