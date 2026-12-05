// The member diet screen shows the food lines under a meal when the plan was
// saved with them: quantity and unit in one string, calories quiet on the right.
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

const diet = vi.fn();
vi.mock('@/components/Guard', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/member/MemberShell', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/lib/api', () => ({
  api: { me: { diet: () => diet() } },
}));

import MemberDietPage from '@/app/(bare)/member/diet/page';

const food = (over: Record<string, unknown>) => ({
  grams: null, protein_g: null, carbs_g: null, fats_g: null, fiber_g: null,
  nutrition_source: 'model' as const, ...over,
});

describe('<MemberDietPage /> food lines', () => {
  it('shows each food with its quantity, unit and calories', async () => {
    diet.mockResolvedValue({
      data: [{
        assignment_id: 'a1', name: 'Lean', description: null, goal: null,
        start_date: null, end_date: null,
        daily: { calories: 1750, protein_g: 135, carbs_g: 145, fats_g: 62.5 },
        meals: [{
          name: 'Breakfast', description: null, meal_type: 'breakfast', day_of_week: null,
          calories: 400, protein_g: 30, carbs_g: 40, fats_g: 10, serving_size: null,
          foods: [
            food({ name: 'Oats', quantity: 60, unit: 'g', calories: 230 }),
            food({ name: 'Paneer', quantity: 100, unit: 'g', calories: 265 }),
          ],
        }],
      }],
    });

    render(<MemberDietPage />);

    expect(await screen.findByText(/60 g\s*Oats/)).toBeInTheDocument();
    expect(screen.getByText(/100 g\s*Paneer/)).toBeInTheDocument();
    expect(screen.getByText('230 kcal')).toBeInTheDocument();
    expect(screen.getByText('265 kcal')).toBeInTheDocument();
    expect(screen.getByLabelText('Foods in this meal')).toBeInTheDocument();
  });
});
