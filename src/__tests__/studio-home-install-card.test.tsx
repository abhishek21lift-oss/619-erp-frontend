// The studio home is a dashboard first. The install offer sits below it, not
// above: on a 390px screen it took the first ~190px and pushed Today's
// Sessions to ~400px. It is a layout decision, so it is pinned here.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { srcPath } from '@/__tests__/helpers/app-routes';

describe('studio home install offer', () => {
  it('renders after the dashboard, not before it', () => {
    const src = readFileSync(srcPath('components', 'StudioHome.tsx'), 'utf8');
    expect(src.indexOf('<PtOsDashboard />')).toBeGreaterThan(-1);
    expect(src.indexOf('<InstallAppCard')).toBeGreaterThan(src.indexOf('<PtOsDashboard />'));
  });
});
