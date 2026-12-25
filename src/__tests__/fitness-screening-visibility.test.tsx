// The save response's warnings render inline after save; fitness testing has
// no consent or PAR-Q prerequisite, so the notice links to neither.
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ScreeningWarningsNotice } from '@/components/pt-os/fitness-testing/ScreeningWarningsNotice';

describe('ScreeningWarningsNotice', () => {
  it('renders warnings without prerequisite links', () => {
    render(<ScreeningWarningsNotice warnings={['No PAR-Q on file.']} />);
    expect(screen.getByText('Screening notes')).toBeTruthy();
    expect(screen.getByText('No PAR-Q on file.')).toBeTruthy();
    expect(screen.queryByText('Review PAR-Q')).toBeNull();
    expect(screen.queryByText('Open consent')).toBeNull();
  });

  it('empty or absent warnings render nothing', () => {
    for (const w of [[], null, undefined, 'x'] as unknown as string[][]) {
      const { container, unmount } = render(<ScreeningWarningsNotice warnings={w} />);
      expect(container.textContent).toBe('');
      unmount();
    }
  });
});
