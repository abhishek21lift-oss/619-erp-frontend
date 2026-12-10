// A mobility record saved when the list was shorter — or with only some rows —
// used to replace the canonical list on edit. The missing regions never
// rendered, so they could not be scored, and the saved assessment silently
// described fewer regions than the form claims to cover.
import { describe, expect, it } from 'vitest';
import {
  bodyRegionsFromStored, initMobilityForm, mobilityTestsFromStored,
} from '@/components/pt-os/mobility-assessment/types';

describe('a stored mobility record with partial rows', () => {
  it('keeps every canonical region, with the stored answers laid over it', () => {
    const regions = bodyRegionsFromStored([
      { region: 'Neck', score: 4, pain: true, restriction: false },
      { region: 'Hip', score: 2, pain: false, restriction: true },
    ]);

    expect(regions).toHaveLength(initMobilityForm().bodyRegions.length);
    expect(regions.find((r) => r.region === 'Neck')).toMatchObject({ score: 4, pain: true });
    expect(regions.find((r) => r.region === 'Hip')).toMatchObject({ score: 2, restriction: true });
    // A region the old record never stored is present and unscored, so the
    // wizard's "score every region" guard can see it.
    expect(regions.find((r) => r.region === 'Wrists')?.score).toBeNull();
  });

  it('turns a missing or malformed list into the unscored form, not a crash', () => {
    for (const stored of [null, undefined, {}, 'nope', 7]) {
      const regions = bodyRegionsFromStored(stored);
      expect(regions).toHaveLength(initMobilityForm().bodyRegions.length);
      expect(regions.every((r) => r.score === null)).toBe(true);
    }
  });

  it('does the same for the movement screens', () => {
    const tests = mobilityTestsFromStored([
      { test: 'Overhead Squat', score: 2, notes: 'Heels lift', pain: false, restriction: true },
    ]);

    expect(tests).toHaveLength(initMobilityForm().mobilityTests.length);
    expect(tests.find((t) => t.test === 'Overhead Squat')).toMatchObject({ score: 2, notes: 'Heels lift' });
    expect(tests.find((t) => t.test === 'Deep Squat')?.score).toBeNull();
  });
});
