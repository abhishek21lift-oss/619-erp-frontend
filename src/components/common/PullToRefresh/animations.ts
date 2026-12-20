// Reusable animation primitives for the pull-to-refresh indicator.
// Interpolation helpers plus the shared settle curve so the physics live in
// one place and stay consistent across stages.

import { clamp } from './utils';

/** Elastic rubber-band curve for content/indicator settle on release —
 *  slight overshoot gives the native "bounce back" feel. */
export const BOUNCE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** Indicator scale grows 0.5 → 1.0 across the pull. */
export const indicatorScale = (progress: number): number => 0.5 + clamp(progress, 0, 1) * 0.5;

/** Arrow rotation tracks the pull 0 → 180deg. */
export const arrowRotation = (progress: number): number => clamp(progress, 0, 1) * 180;

/** Fade the indicator in slightly ahead of the pull for a responsive feel. */
export const indicatorOpacity = (progress: number): number => clamp(progress * 1.25, 0, 1);
