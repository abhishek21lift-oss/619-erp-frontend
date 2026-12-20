import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import FitnessRadarChart from '@/components/pt-os/FitnessRadarChart';

const DATA = [
  { category: 'Blood Pressure', score: 70 },
  { category: 'Anthropometrics', score: 60 },
  { category: 'Body Comp.', score: null },
  { category: 'Cardio', score: 80 },
];

describe('FitnessRadarChart', () => {
  it('labels the chart and plots the measured categories without turning a null into zero', () => {
    const { container } = render(<FitnessRadarChart data={DATA} />);
    expect(screen.getByRole('img', { name: /radar chart/i })).toBeInTheDocument();
    for (const d of DATA) expect(screen.getByText(d.category)).toBeInTheDocument();

    // One dot per measured category; the null category has no point at all.
    expect(container.querySelectorAll('circle')).toHaveLength(3);
    expect(container.querySelector('circle title')?.textContent).toContain('Blood Pressure: 70%');
    expect(container.textContent).not.toContain('Body Comp.: 0%');
  });

  it('omits the filled polygon until at least three categories are measured', () => {
    const { container, rerender } = render(
      <FitnessRadarChart data={[{ category: 'Cardio', score: 80 }, { category: 'Strength', score: 70 }]} />,
    );
    // Four grid rings only.
    expect(container.querySelectorAll('polygon')).toHaveLength(4);
    rerender(<FitnessRadarChart data={DATA} />);
    // Four grid rings plus the measured series.
    expect(container.querySelectorAll('polygon')).toHaveLength(5);
  });
});
