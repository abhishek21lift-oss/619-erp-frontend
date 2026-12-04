import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { StepStress } from '@/components/pt-os/lifestyle-assessment/StepStress';
import { initLifestyleForm } from '@/components/pt-os/lifestyle-assessment/types';

describe('the Stress & Mental Health step', () => {
  it('writes the mental health rating', () => {
    const set = vi.fn();
    render(<StepStress form={initLifestyleForm()} set={set} />);
    fireEvent.change(screen.getByRole('slider', { name: /mental health/i }), { target: { value: '7' } });
    expect(set).toHaveBeenCalledWith('mentalHealthPerception', '7');
  });

  it('keeps None exclusive', () => {
    const set = vi.fn();
    const form = { ...initLifestyleForm(), stressManagementTechniques: ['exercise' as const] };
    render(<StepStress form={form} set={set} />);
    fireEvent.click(screen.getByRole('button', { name: /^none$/i }));
    expect(set).toHaveBeenCalledWith('stressManagementTechniques', ['none']);
  });

  it('clears None when another technique is chosen', () => {
    const set = vi.fn();
    const form = { ...initLifestyleForm(), stressManagementTechniques: ['none' as const] };
    render(<StepStress form={form} set={set} />);
    fireEvent.click(screen.getByRole('button', { name: /^exercise \/ physical activity$/i }));
    expect(set).toHaveBeenCalledWith('stressManagementTechniques', ['exercise']);
  });
});
