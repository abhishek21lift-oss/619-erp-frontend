// Retired fields stay readable for old records but are never written again.
//
// Fit Testing owns sit-and-reach; Posture's old coach_notes blob is only a
// read fallback for summary text on records written before the structured
// summary existed.

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readApp } from '@/__tests__/helpers/app-routes';
import StepPerformanceMetrics from '@/components/pt-os/mobility-assessment/StepPerformanceMetrics';
import { initMobilityForm } from '@/components/pt-os/mobility-assessment/types';
import { initPostureForm } from '@/components/pt-os/posture-assessment/types';

describe('mobility sit-and-reach is read-only history', () => {
  it('shows an older value without a clear action that could write it', () => {
    const form = { ...initMobilityForm(), sitReachCm: '24' };
    render(<StepPerformanceMetrics form={form} set={vi.fn()} />);
    expect(screen.getByText(/Sit & Reach \(older record\)/)).toBeTruthy();
    expect(screen.getByText(/24 cm/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it('keeps the legacy field out of the save payload', () => {
    const page = readApp('pt-os', 'mobility-assessment', 'page.tsx');
    expect(page).not.toMatch(/sit_reach_cm\s*:/);
  });
});

describe('posture coach_notes is a read fallback only', () => {
  it('is no longer part of the editable form', () => {
    expect(initPostureForm()).not.toHaveProperty('coachNotes');
  });

  it('is not written while older summary fallbacks stay readable', () => {
    const page = readApp('pt-os', 'posture-assessment', 'page.tsx');
    expect(page).not.toMatch(/coach_notes\s*:/);
    expect(page).toContain('coachNotesRaw.initial_observations');
    expect(page).toContain('coachNotesRaw.corrective_strategy');
  });
});
