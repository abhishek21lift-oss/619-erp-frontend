import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ExerciseFilterRail } from '@/components/pt-os/exercise-library/ExerciseFilterRail';
import { EMPTY_FILTERS } from '@/components/pt-os/exercise-library/useExerciseLibrary';
import { exerciseRegion, regionTone, NEUTRAL_TONE } from '@/components/pt-os/exercise-library/libraryTheme';
import type { ExerciseMeta } from '@/lib/api';

const meta: ExerciseMeta = {
  muscles: [],
  muscles_by_region: {},
  equipment: [],
  categories: [],
  difficulties: [],
  movement_patterns: [],
  families: [],
  training_types: [],
  verification_statuses: [],
  body_groups: [
    { slug: 'Legs', name: 'Legs', count: 239 },
    { slug: 'Power & Athletic', name: 'Power & Athletic', count: 78 },
    { slug: 'Mobility & Recovery', name: 'Mobility & Recovery', count: 30 },
  ],
  mechanics: [],
  forces: [],
  total: 1193,
  custom_total: 0,
  all_muscles: [],
  all_equipment: [],
  all_categories: [],
};

describe('the supplied body groups', () => {
  it('are the rail filter, not the inflated muscle-region roll-up', () => {
    const onChange = vi.fn();
    render(
      <ExerciseFilterRail
        meta={meta}
        filters={EMPTY_FILTERS}
        activeCount={0}
        onChange={onChange}
        onReset={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Power & Athletic/ }));
    expect(onChange).toHaveBeenCalledWith('body_group', 'Power & Athletic');
  });

  it('colour the two new groups instead of falling back to grey', () => {
    expect(regionTone('Power & Athletic')).not.toBe(NEUTRAL_TONE);
    expect(regionTone('Mobility & Recovery')).not.toBe(NEUTRAL_TONE);
  });

  it('drive the card tone before the anatomical region', () => {
    expect(exerciseRegion({ body_group: 'Mobility & Recovery', body_region: 'Lower Body' }))
      .toBe('Mobility & Recovery');
  });
});
