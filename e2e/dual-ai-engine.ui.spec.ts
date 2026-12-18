import { test, expect } from '@playwright/test';
import { PLATFORM_STORAGE_STATE } from './helpers/session';

/**
 * Exclusive global AI engine switch.
 *
 * Runs when the E2E backend is wired to a reachable OpenCode runtime (a local
 * mock or real `opencode serve`) and started with E2E_OPENCODE_MOCK=1. The
 * test drives the real Command Center UI against the real API and database,
 * proves both directions switch, persistence after reload and the audit trail.
 */
test.use({ storageState: PLATFORM_STORAGE_STATE });
test.describe.configure({ timeout: 180_000 });

test.describe('Exclusive AI engine switch', () => {
  test.skip(process.env.E2E_OPENCODE_MOCK !== '1', 'requires E2E_OPENCODE_MOCK=1 and a configured OpenCode runtime');

  test('operator switches OpenRouter -> OpenCode -> OpenRouter and both persist with audit', async ({ page }) => {
    const dialogs: string[] = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.accept();
    });

    await page.goto('/platform?tab=ai');
    await expect(page.getByText('Exclusive AI engine')).toBeVisible({ timeout: 60_000 });

    const group = page.getByRole('radiogroup', { name: 'AI engine' });
    const openrouter = group.getByRole('radio', { name: /OpenRouter gateway/ });
    const opencode = group.getByRole('radio', { name: /OpenCode/ });
    await expect(openrouter).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Active: OpenRouter gateway')).toBeVisible();

    await page.getByRole('button', { name: 'Check engine health' }).click();
    await expect(opencode).toContainText(/ready/);

    await opencode.click();
    await expect(opencode).toHaveAttribute('aria-checked', 'true');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/platform/ai/engine/models') && r.status() === 200),
      page.getByRole('button', { name: 'Load models' }).click(),
    ]);
    await expect(page.getByText('1 eligible of 2 discovered models.')).toBeVisible();

    const policy = page.getByLabel(/I reviewed the OpenCode provider/);
    await expect(policy).not.toBeChecked();
    await policy.check();

    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/platform/ai/engine')
          && r.request().method() === 'PUT'
          && r.status() === 200,
      ),
      page.getByRole('button', { name: 'Switch to OpenCode' }).click(),
    ]);
    await expect(page.getByText('Active: OpenCode')).toBeVisible();
    expect(dialogs.some((m) => /Switch all NEW AI requests to OpenCode/.test(m))).toBe(true);

    await page.reload();
    await expect(page.getByText('Exclusive AI engine')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Active: OpenCode')).toBeVisible();
    await expect(page.getByText('OpenRouter gateway → OpenCode')).toBeVisible();

    await page.getByRole('radiogroup', { name: 'AI engine' })
      .getByRole('radio', { name: /OpenRouter gateway/ }).click();
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/platform/ai/engine')
          && r.request().method() === 'PUT'
          && r.status() === 200,
      ),
      page.getByRole('button', { name: 'Switch to OpenRouter gateway' }).click(),
    ]);
    await expect(page.getByText('Active: OpenRouter gateway')).toBeVisible();
    expect(dialogs.some((m) => /Switch all NEW AI requests to OpenRouter gateway/.test(m))).toBe(true);

    await page.reload();
    await expect(page.getByText('Exclusive AI engine')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Active: OpenRouter gateway')).toBeVisible();
    await expect(page.getByText('OpenCode → OpenRouter gateway')).toBeVisible();
  });
});
