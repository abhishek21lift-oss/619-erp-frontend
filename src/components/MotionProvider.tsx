'use client';

// Framer Motion's reduced-motion preference and shared LazyMotion features.
//
// Mounted by the authenticated route trees (and the member portal) rather than
// the root layout, so public marketing and signed-out pages ship no animation
// runtime. Anything rendering `m.*` outside AppShell needs this ancestor.
import { LazyMotion, MotionConfig, domAnimation } from 'framer-motion';

export default function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation}>{children}</LazyMotion>
    </MotionConfig>
  );
}
