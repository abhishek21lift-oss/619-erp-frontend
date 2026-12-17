import { describe, expect, it } from 'vitest';
import {
  fittedLeftMargin, fittedRightMargin, fittedTickValues, integerTickValues, tickTextWidth,
} from '@/components/visualizations/theme/axisFit';

describe('chart axis fitting', () => {
  it('widens the left gutter for a formatted y label that would clip', () => {
    // "72.7k kg" is wider than the old compact 32px gutter.
    const compactBase = 32;
    const margin = fittedLeftMargin(compactBase, [0, 72735], (v) => `${v.toFixed(0)} kg`);
    expect(margin).toBeGreaterThan(compactBase);
    expect(margin).toBeGreaterThanOrEqual(tickTextWidth('80009 kg'));
  });

  it('keeps the base gutter when every label already fits', () => {
    expect(fittedLeftMargin(44, [0, 5], (v) => String(v))).toBe(44);
  });

  it('reserves half the last x label so it is not clipped by the right edge', () => {
    expect(fittedRightMargin(10, ['21 Sep', '17-12-2026'])).toBeGreaterThanOrEqual(
      Math.ceil(tickTextWidth('17-12-2026') / 2) + 3,
    );
  });

  it('thins 14 weekly labels on a phone plot to a readable handful', () => {
    const labels = Array.from({ length: 14 }, (_, i) => `W${i + 1} Sep`);
    const kept = fittedTickValues(labels, 240);
    expect(kept.length).toBeLessThan(labels.length);
    expect(kept.length).toBeGreaterThanOrEqual(2);
    expect(kept[0]).toBe(labels[0]);
    // No two kept labels collide at this plot width.
    expect(kept.length * (tickTextWidth('W14 Sep') + 12)).toBeLessThanOrEqual(240);
  });

  it('leaves a short label list untouched', () => {
    expect(fittedTickValues(['A', 'B', 'C'], 400)).toEqual(['A', 'B', 'C']);
  });

  it('keeps count ticks whole numbers', () => {
    expect(integerTickValues(5)).toEqual([0, 1, 2, 3, 4, 5]);
    const ticks = integerTickValues(16);
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks.every((t) => Number.isInteger(t))).toBe(true);
    expect(ticks[0]).toBe(0);
  });
});
