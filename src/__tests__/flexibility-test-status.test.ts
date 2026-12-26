import { describe, expect, it } from 'vitest';
import {
  buildFlexibilityPayload, deriveFlexibility, initFlexibilityForm,
} from '@/lib/flexibility-protocol';
import { flexibilityTestHasData, flexibilityTestWatch } from '@/components/pt-os/fitness-testing/flexibility/test-status';

const derive = (form: ReturnType<typeof initFlexibilityForm>) =>
  deriveFlexibility(buildFlexibilityPayload(form));

describe('flexibility test status helpers', () => {
  it('treats an untouched form as empty, even though the payload fills defaults', () => {
    const form = initFlexibilityForm();
    for (const key of ['quadriceps', 'hamstrings', 'hip_flexors', 'sit_and_reach', 'shoulder_reach'] as const) {
      expect(flexibilityTestHasData(form, key), key).toBe(false);
      expect(flexibilityTestWatch(form, derive(form), key), key).toBe(false);
    }
  });

  it('counts raw measurements and derives watch only for answered sides', () => {
    const form = initFlexibilityForm();
    form.hamstrings.angleDeg.left = '66';
    form.hamstrings.kneeExtended.left = true;
    form.hamstrings.pelvic.left = false;
    expect(flexibilityTestHasData(form, 'hamstrings')).toBe(true);
    expect(flexibilityTestWatch(form, derive(form), 'hamstrings')).toBe(true);

    const quad = initFlexibilityForm();
    quad.quadriceps.contact.left = false;
    quad.quadriceps.pain.left = false;
    quad.quadriceps.pelvic.left = false;
    expect(flexibilityTestHasData(quad, 'quadriceps')).toBe(true);
    expect(flexibilityTestWatch(quad, derive(quad), 'quadriceps')).toBe(true);
  });

  it('does not watch a partially answered side whose payload got defaulted', () => {
    const quad = initFlexibilityForm();
    quad.quadriceps.contact.left = false;
    expect(flexibilityTestHasData(quad, 'quadriceps')).toBe(true);
    expect(flexibilityTestWatch(quad, derive(quad), 'quadriceps')).toBe(false);

    const ham = initFlexibilityForm();
    ham.hamstrings.angleDeg.left = '66';
    expect(flexibilityTestHasData(ham, 'hamstrings')).toBe(true);
    expect(flexibilityTestWatch(ham, derive(ham), 'hamstrings')).toBe(false);
  });

  it('flags sit and reach attempts that are invalid or flagged', () => {
    const form = initFlexibilityForm();
    form.sitAndReach.attempts = [{ inches: '18', valid: false }];
    expect(flexibilityTestHasData(form, 'sit_and_reach')).toBe(true);
    expect(flexibilityTestWatch(form, derive(form), 'sit_and_reach')).toBe(true);

    form.sitAndReach.attempts = [{ inches: '18', valid: true }];
    expect(flexibilityTestWatch(form, derive(form), 'sit_and_reach')).toBe(false);
  });
});
