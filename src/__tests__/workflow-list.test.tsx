import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { render } from '@testing-library/react';

vi.mock('framer-motion', () => {
  const cache = new Map<string, unknown>();
  return {
    useReducedMotion: () => true,
    useScroll: () => ({ scrollYProgress: { get: () => 0 } }),
    useTransform: () => 0,
    m: new Proxy({}, {
      get: (_target, tag: string) => {
        if (!cache.has(tag)) {
          cache.set(tag, ({ children, initial, animate, transition, whileInView, viewport, style, ...rest }: Record<string, unknown>) => {
            void initial; void animate; void transition; void whileInView; void viewport;
            return React.createElement(tag, { ...rest, style }, children as React.ReactNode);
          });
        }
        return cache.get(tag);
      },
    }),
  };
});

import WorkflowSection from '@/components/landing/WorkflowSection';

describe('WorkflowSection', () => {
  it('renders list items as direct children of the ordered list', () => {
    const { container } = render(<WorkflowSection />);
    const list = container.querySelector('ol');
    expect(list).not.toBeNull();
    const children = Array.from(list!.children);
    expect(children.length).toBeGreaterThan(0);
    expect(children.every((child) => child.tagName === 'LI')).toBe(true);
  });
});
