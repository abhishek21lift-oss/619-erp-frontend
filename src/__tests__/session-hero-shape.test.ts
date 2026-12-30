// The workout-log session logger sits inside the shell like every other page.
//
// It used to be the only screen that cancelled the shell's horizontal padding
// (`-mx-[16px] md:-mx-[24px]`) and rounded only its bottom corners, so it ran
// edge to edge with square corners jammed into both sides of the display while
// every other hero is an inset card. Next to the dashboard that does not read
// as intent — it reads as the one screen that is broken.
//
// 2026-12-30: Option B "One-thing focus" intentionally replaces the inset white
// sheet hero with a compact canvas header above the exercise cards, so the old
// sheet-radius pin is gone. The shell-padding, top-offset and single-inset
// invariants still apply.
//
// Guarded at the source: this is pure layout, nothing throws, and the failure
// is only visible by putting two screenshots side by side.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appPath } from '@/__tests__/helpers/app-routes';

const raw = readFileSync(
  appPath('pt-os', 'clients', '[id]', 'workout-log', '[sessionId]', 'page.tsx'),
  'utf8',
);

/**
 * The file with comments removed.
 *
 * The comment above the wrapper explains what the layout used to be, and names
 * the old classes to do it. Asserting against the raw text made that
 * explanation fail the test — the prose describing the fix would have had to
 * be deleted to make the fix pass, which is exactly backwards.
 */
const page = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const dashboard = readFileSync(
  join(__dirname, '..', 'components', 'dashboards', 'PtOsDashboard.tsx'),
  'utf8',
);

describe('the session logger sits inside the shell like the rest', () => {
  it('does not cancel the shell padding', () => {
    // The exact shape of the old bug, in both breakpoint forms.
    expect(page).not.toMatch(/-mx-\[16px\]/);
    expect(page).not.toMatch(/md:-mx-\[24px\]/);
  });

  it('keeps the compact focus column inside the shell', () => {
    expect(page).not.toContain('rounded-b-[28px]');
    expect(page).toMatch(/<div className="pt-1 pb-32">\s*<div className="mx-auto max-w-2xl">/);
  });

  it("keeps the dashboard's extra 4px above the page", () => {
    // .shell-main gives every page 16px; the dashboard adds pt-1 on top before
    // its hero. Without the same here this one sat visibly tighter under the
    // top bar than the hero it is meant to match.
    expect(page).toMatch(/className="pt-1 pb-32"/);
    expect(dashboard).toMatch(/max-w-7xl pt-1/);
  });

  it('does not indent the content a second time', () => {
    // The body below the header used to carry px-[16px] md:px-[24px] purely to
    // re-add the inset the wrapper was cancelling. Left in place it would now
    // double up and leave every card narrower than the header above it.
    expect(page).not.toContain('px-[16px]');
  });
});
