// Public motion is CSS-only: the marketing and signed-out pages must render
// their content without JavaScript and must not pull framer-motion into the
// visitor bundle again.
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Reveal } from '@/components/landing/primitives';

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.tsx?$/.test(entry)) out.push(p);
  }
  return out;
}

describe('public surface motion', () => {
  it('Reveal starts visible and carries the CSS hook', () => {
    render(
      <Reveal y={12}>
        <p>Visible copy</p>
      </Reveal>,
    );
    const wrapper = screen.getByText('Visible copy').parentElement!;
    expect(wrapper.className).toContain('landing-reveal');
    expect(wrapper.style.getPropertyValue('--reveal-y')).toBe('12px');
    expect(wrapper.style.opacity).toBe('');
  });

  it('ships no framer-motion on the public landing or pull-to-refresh path', () => {
    const files = [
      ...walk(join(process.cwd(), 'src/components/landing')),
      ...walk(join(process.cwd(), 'src/components/common/PullToRefresh')),
      join(process.cwd(), 'src/components/LandingPage.tsx'),
      join(process.cwd(), 'src/components/PublicPullToRefresh.tsx'),
      join(process.cwd(), 'src/components/StudioHome.tsx'),
      join(process.cwd(), 'src/components/ChromeGate.tsx'),
      join(process.cwd(), 'src/components/RouteError.tsx'),
      join(process.cwd(), 'src/app/layout.tsx'),
      join(process.cwd(), 'src/lib/toast.tsx'),
      join(process.cwd(), 'src/components/auth/SignInScreen.tsx'),
      join(process.cwd(), 'src/app/(bare)/sign/page.tsx'),
      join(process.cwd(), 'src/app/(bare)/client/activate/page.tsx'),
      join(process.cwd(), 'src/app/(bare)/auth/set-password/page.tsx'),
      join(process.cwd(), 'src/components/pt-os/shared/StepperTimeline.tsx'),
      join(process.cwd(), 'src/components/pt-os/shared/RiskLevelBanner.tsx'),
      join(process.cwd(), 'src/components/ui/Card.tsx'),
      join(process.cwd(), 'src/components/ui/PageHero.tsx'),
    ];
    const offenders = files.filter((f) => /from ['"]framer-motion['"]/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('reveal defaults to visible without scroll-driven support and disables motion when reduced', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toMatch(/\.landing-reveal\s*\{\s*animation:/);
    expect(css).toContain('@supports (animation-timeline: view())');
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.landing-reveal/);
  });
});
