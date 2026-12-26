// Presentation helpers shared by the overview cards, test-screen status pill
// and summary rows. They read the raw form state on purpose: the JSON payload
// fills unanswered booleans with protocol defaults, so `derived` alone would
// show a verdict on a test nobody has touched yet.

import type {
  FlexibilityDerived, FlexibilityFormState, FlexibilityTestKey,
} from '@/lib/flexibility-protocol';

const filled = (v: string) => v.trim() !== '';
const SIDES = ['left', 'right'] as const;

/** Has the trainer entered anything for this test yet? */
export function flexibilityTestHasData(form: FlexibilityFormState, key: FlexibilityTestKey): boolean {
  switch (key) {
    case 'quadriceps': {
      const q = form.quadriceps;
      return SIDES.some((s) =>
        q.contact[s] != null || q.pain[s] != null || q.pelvic[s] != null || filled(q.distanceCm[s]));
    }
    case 'hamstrings': {
      const h = form.hamstrings;
      return SIDES.some((s) =>
        filled(h.angleDeg[s]) || h.kneeExtended[s] != null || h.pelvic[s] != null || h.pain[s] != null);
    }
    case 'hip_flexors': {
      const x = form.hipFlexors;
      return SIDES.some((s) =>
        x.thighPosition[s] !== '' || filled(x.kneeFlexionDeg[s]) || x.pelvic[s] != null || x.pain[s] != null);
    }
    case 'sit_and_reach':
      return form.sitAndReach.attempts.some((a) => filled(a.inches));
    case 'shoulder_reach': {
      const sh = form.shoulderReach;
      return SIDES.some((s) => sh.reach[s] !== '' || sh.pain[s] != null);
    }
  }
}

/** True when this test currently carries a result that needs a check. */
export function flexibilityTestWatch(
  form: FlexibilityFormState,
  derived: FlexibilityDerived,
  key: FlexibilityTestKey,
): boolean {
  switch (key) {
    case 'quadriceps': {
      const t = derived.tests.quadriceps;
      if (t.unable_to_complete) return false;
      const q = form.quadriceps;
      return SIDES.some((s) => {
        const measured = q.contact[s] != null && q.pain[s] != null && q.pelvic[s] != null;
        return measured && t.sides_interpretation[s] === 'Possible tightness';
      });
    }
    case 'hamstrings': {
      const t = derived.tests.hamstrings;
      if (t.unable_to_complete) return false;
      const h = form.hamstrings;
      return SIDES.some((s) => {
        const measured = filled(h.angleDeg[s]) && h.kneeExtended[s] != null && h.pelvic[s] != null;
        return measured && (t.sides_validity[s] === 'invalid_repeat' || t.sides_interpretation[s] === 'Below reference range');
      });
    }
    case 'hip_flexors': {
      const t = derived.tests.hip_flexors;
      if (t.unable_to_complete) return false;
      const x = form.hipFlexors;
      return SIDES.some((s) => {
        const measured = x.thighPosition[s] !== '' && x.pelvic[s] != null;
        return measured && t.sides_interpretation[s] === 'Possible hip flexor restriction';
      });
    }
    case 'sit_and_reach': {
      const t = derived.tests.sit_and_reach;
      if (t.unable_to_complete) return false;
      return t.attempts.length > 0 && (t.best_attempt_index == null || t.knee_bending || t.bouncing);
    }
    case 'shoulder_reach': {
      const t = derived.tests.shoulder_reach;
      if (!t || t.unable_to_complete) return false;
      const sh = form.shoulderReach;
      return SIDES.some((s) => sh.reach[s] !== '' && t.sides_interpretation[s] === 'Possible restriction');
    }
  }
}
