import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { appPath } from '@/__tests__/helpers/app-routes';

describe('member Home daily check-in', () => {
  const page = readFileSync(appPath('member', 'dashboard', 'page.tsx'), 'utf8');

  it('places the check-in between the actions and the feedback prompt', () => {
    expect(page).toContain("import DailyCheckin from '@/components/member/DailyCheckin'");
    const at = page.indexOf('<DailyCheckin />');
    expect(at).toBeGreaterThan(page.indexOf('<HomeActions />'));
    expect(at).toBeLessThan(page.indexOf('<FeedbackPrompt />'));
  });
});
