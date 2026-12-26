import type { ReactNode } from 'react';
import type { FlexibilityTestKey } from '@/lib/flexibility-protocol';

/** The five test glyphs from the approved rich prototype. Decorative. */
export function FlexIcon({ test, size = 20 }: { test: FlexibilityTestKey; size?: number }) {
  const paths: Record<FlexibilityTestKey, ReactNode> = {
    quadriceps: (
      <>
        <path d="M6 21V9a3 3 0 0 1 3-3h1" />
        <path d="M18 3v12a3 3 0 0 1-3 3h-1" />
        <path d="M6 21h5" />
        <path d="M13 3h5" />
      </>
    ),
    hamstrings: (
      <>
        <path d="M4 20 20 4" />
        <path d="M4 14v6h6" />
        <path d="M20 10V4h-6" />
      </>
    ),
    hip_flexors: (
      <>
        <circle cx="12" cy="5" r="2.5" />
        <path d="M12 7.5V14l-3 7" />
        <path d="M12 14l4 3" />
        <path d="M7 11h10" />
      </>
    ),
    sit_and_reach: (
      <>
        <path d="M3 17h18" />
        <path d="M7 17V9h10v8" />
        <path d="M12 5v4" />
        <path d="m10 7 2 2 2-2" />
      </>
    ),
    shoulder_reach: (
      <>
        <path d="M4 20c3-9 6-13 10-13 2 0 3 1.4 3 3.2 0 3-3.4 5-8 5" />
        <path d="M14 7c2 0 3.5 1.8 3.5 4" />
        <path d="M4 20h16" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[test]}
    </svg>
  );
}

export default FlexIcon;
