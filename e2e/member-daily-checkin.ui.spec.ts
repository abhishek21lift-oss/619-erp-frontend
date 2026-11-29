import { test, expect, type Page } from '@playwright/test';
import { ALPHA_MEMBER, apiGet, memberApiToken } from './helpers/session';

/**
 * Journey — a member logs the daily check-in on Home.
 *
 * The source-level audit can prove the card uses the house controls; only a
 * real submit proves the values reached the journal. The read-back through
 * `/api/me/habits` is answered from the database, not from state the browser
 * kept, and the same day stays one row because the card merges into it.
 */

type HabitLog = {
  log_date: string;
  energy_level: number | null;
  soreness_level: number | null;
  sleep_hours: number | null;
};

type HabitResponse = { data: HabitLog[] };

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Member — daily check-in on home', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(90_000);
  let page: Page;
  let token: string;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    page = await browser.newPage();
    await page.goto('/member-login');
    await page.getByLabel('Email address').fill(ALPHA_MEMBER.email);
    await page.getByLabel('Password', { exact: true }).fill(ALPHA_MEMBER.password);
    await Promise.all([
      page.waitForURL((url) => url.pathname.startsWith('/member'), { timeout: 30_000 }),
      page.getByRole('button', { name: /log in|sign in/i }).first().click(),
    ]);
    token = await memberApiToken();
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('the saved check-in is the row in the database', async () => {
    await page.goto('/member/dashboard');

    const card = page.getByRole('region', { name: 'Daily check-in' });
    await expect(card).toBeVisible({ timeout: 20_000 });

    // A day that already has a check-in opens on the summary; edit it.
    const edit = card.getByRole('button', { name: 'Edit' });
    if (await edit.isVisible()) await edit.click();

    await card.getByRole('group', { name: /Energy/ }).getByRole('button', { name: '4', exact: true }).click();
    await card.getByRole('group', { name: /Soreness/ }).getByRole('button', { name: '2', exact: true }).click();
    await card.getByLabel('Sleep').fill('7.5');

    await card.getByRole('button', { name: /Save check-in|Update check-in/ }).click();

    await expect(card.getByRole('status')).toContainText('Energy 4', { timeout: 15_000 });
    await expect(card.getByRole('status')).toContainText('7.5 h sleep');

    const day = today();
    const body = await apiGet<HabitResponse>(`/api/me/habits?from=${day}&to=${day}`, token);
    expect(body.data).toHaveLength(1);
    const row = body.data[0];
    expect(row.log_date).toBe(day);
    expect(row.energy_level).toBe(4);
    expect(row.soreness_level).toBe(2);
    expect(Number(row.sleep_hours)).toBe(7.5);
  });
});
