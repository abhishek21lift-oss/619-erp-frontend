// Bklit sunburst — integration, not geometry.
//
// The component is copied source, so the risk is drift: an upgrade that
// changes the children contract, or a token rename that leaves every fill
// pointing at nothing. These assert the layout contract (one group per arc),
// the accessible name, and that drill-down still reports the new focus.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SunburstChart } from '@/components/charts/sunburst-chart';
import { SunburstSegment } from '@/components/charts/sunburst-segment';
import { buildArcs } from '@/components/charts/sunburst';

const data = {
  name: 'Revenue',
  children: [
    {
      name: 'Product',
      children: [
        { name: 'Enterprise', value: 198 },
        { name: 'Pro', value: 145 },
      ],
    },
    {
      name: 'Services',
      children: [{ name: 'Consulting', value: 160 }],
    },
  ],
};

const segments = (count: number) =>
  Array.from({ length: count }, (_, index) => (
    <SunburstSegment key={index} index={index} />
  ));

describe('SunburstChart — layout follows the data', () => {
  it('renders one segment group per arc', () => {
    const { arcs } = buildArcs(data);
    const { container } = render(
      <SunburstChart data={data}>{segments(arcs.length)}</SunburstChart>
    );
    expect(
      container.querySelectorAll('svg g > path[fill="transparent"]')
    ).toHaveLength(arcs.length);
  });

  it('names the chart for assistive technology', () => {
    render(
      <SunburstChart data={data}>
        {segments(buildArcs(data).arcs.length)}
      </SunburstChart>
    );
    expect(
      screen.getByRole('img', { name: /sunburst chart of revenue/i })
    ).toBeInTheDocument();
  });

  it('drills into a parent segment and reports the new focus', () => {
    const { arcs, rootId } = buildArcs(data);
    const onFocusChange = vi.fn();
    const { container } = render(
      <SunburstChart data={data} focusId={rootId} onFocusChange={onFocusChange}>
        {segments(arcs.length)}
      </SunburstChart>
    );

    // Parent segments are the ones the component marks clickable; leaves are not.
    const parent = container.querySelector('svg g[style*="pointer"]');
    expect(parent).not.toBeNull();

    fireEvent.click(parent!);
    expect(onFocusChange).toHaveBeenCalledTimes(1);
    expect(onFocusChange.mock.calls[0][0]).not.toBe(rootId);
  });
});
