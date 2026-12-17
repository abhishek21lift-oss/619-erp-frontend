import { test, expect, type Page } from '@playwright/test';
import { apiToken, apiGet, apiPost, apiPatch, apiPut, apiDelete, gotoApp } from './helpers/session';

/**
 * Journey — PT session ledger panel.
 *
 * A fresh client is arranged through the API with one active custom term
 * (8 sessions over 30 days), because the form under test is the ledger panel's
 * management of that term, not the enrolment screen. Every write in these
 * tests then goes through the real panel controls: manual credits, using a
 * manual credit, adjustments, reversals, term pause/resume, term correction and
 * the studio policy. Each assertion reads the ledger back through the API, so
 * a toast alone cannot pass.
 */

type Policy = {
  carry_forward_mode: 'none' | 'capped' | 'full';
  carry_forward_cap_sessions: number | null;
  grace_period_days: number;
  booking_reservations_enabled: boolean;
  no_show_consumption_enabled: boolean;
  pause_extends_validity: boolean;
};

type Term = {
  id: string;
  package_name: string | null;
  status: string;
  session_count: number | null;
  valid_from: string;
  valid_until: string;
  remaining: number;
  reserved: number;
  available: number;
};

type Entry = {
  id: string;
  term_id: string | null;
  entry_type: string;
  quantity: number;
  note: string | null;
  reverses_ledger_id: string | null;
};

type Ledger = {
  authority: string;
  manual_balance: number;
  term_balance: number;
  terms: Term[];
  entries: Entry[];
  policy: Policy;
};

const PACKAGE_NAME = 'E2E Ledger Package';

let token = '';
let seq = 0;
const RUN = Date.now().toString(36).toUpperCase();
const uniqueName = () => `E2E-LEDGER-${RUN}-${++seq}`;
const uniqueMobile = () => `9${String(Date.now() + ++seq).slice(-9)}`;

/** A calendar date in the studio's own timezone, `days` from today. */
function studioDay(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function createEnrolledClient(): Promise<string> {
  const created = await apiPost<{ data: { id: string } }>('/api/pt-os/clients', token, {
    name: uniqueName(),
    mobile: uniqueMobile(),
    gender: 'male',
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const id = created.body.data.id;

  const enrolled = await apiPatch(`/api/pt-os/clients/${id}`, token, {
    status: 'active',
    pt_start_date: studioDay(0),
    pt_end_date: studioDay(29),
    duration_months: 1,
    sessions_per_week: 2,
    pt_session_count: 8,
    package_type: PACKAGE_NAME,
    final_amount: 8000,
    paid_amount: 0,
  });
  expect(enrolled.status, JSON.stringify(enrolled.body)).toBe(200);
  return id;
}

const readLedger = (clientId: string) =>
  apiGet<{ data: Ledger }>(`/api/pt-os/clients/${clientId}/pt-ledger`, token).then((r) => r.data);

const readPolicy = () =>
  apiGet<{ data: Policy }>('/api/pt-os/pt-ledger/policy', token).then((r) => r.data);

async function openLedger(page: Page, clientId: string) {
  await gotoApp(page, `/pt-os/session-balance?client_id=${clientId}`);
  await expect(page.getByRole('heading', { name: 'Session Ledger', level: 2 }))
    .toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('article', { name: `Term ${PACKAGE_NAME}` })).toBeVisible({ timeout: 15_000 });
}

test.describe('Session ledger panel', () => {
  const created: string[] = [];

  test.beforeAll(async () => {
    token = await apiToken();
  });

  test.afterAll(async () => {
    for (const id of created) await apiDelete(`/api/pt-os/clients/${id}`, token);
  });

  test('manual credit, use, adjustment and reversal reach the ledger', async ({ page }) => {
    test.setTimeout(90_000);
    const clientId = await createEnrolledClient();
    created.push(clientId);
    await openLedger(page, clientId);

    // Grant a manual credit through the panel.
    await page.getByLabel('Manual sessions to add').fill('2');
    await page.getByLabel('Note (optional)').fill('E2E manual credit');
    await page.getByRole('button', { name: 'Add manual credit' }).click();
    await expect(page.getByRole('button', { name: /Use one manual session credit \(2 left\)/ }))
      .toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await readLedger(clientId)).manual_balance, { timeout: 15_000 }).toBe(2);
    let ledger = await readLedger(clientId);
    const granted = ledger.entries.find((e) => e.entry_type === 'manual_credit');
    expect(granted?.quantity).toBe(2);
    expect(granted?.note).toBe('E2E manual credit');
    await expect(page.getByRole('region', { name: 'Session ledger history' }))
      .toContainText('E2E manual credit');

    // Use one manual credit (confirmation required).
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /Use one manual session credit \(2 left\)/ }).click();
    await expect(page.getByRole('button', { name: /Use one manual session credit \(1 left\)/ }))
      .toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await readLedger(clientId)).manual_balance, { timeout: 15_000 }).toBe(1);

    // Add a positive manual-bucket adjustment through the panel.
    const adjust = page.getByRole('region', { name: 'Adjust session credits' });
    await adjust.getByLabel('Apply to').selectOption('');
    await adjust.getByLabel(/Credit change/).fill('1');
    await adjust.getByLabel('Note', { exact: true }).fill('E2E manual adjustment');
    await adjust.getByRole('button', { name: 'Apply adjustment' }).click();
    await expect(adjust.getByLabel(/Credit change/)).toHaveValue('', { timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Use one manual session credit \(2 left\)/ }))
      .toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await readLedger(clientId)).manual_balance, { timeout: 15_000 }).toBe(2);
    ledger = await readLedger(clientId);
    const adjustment = ledger.entries.find((e) => e.entry_type === 'adjustment');
    expect(adjustment?.quantity).toBe(1);
    expect(adjustment?.term_id).toBeNull();
    expect(adjustment?.note).toBe('E2E manual adjustment');

    // Reverse the original manual credit: 2 - 2 leaves 0.
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Reverse Manual credit entry of +2' }).click();
    await expect(page.getByRole('button', { name: /Use one manual session credit \(0 left\)/ }))
      .toBeDisabled({ timeout: 15_000 });
    await expect.poll(async () => (await readLedger(clientId)).manual_balance, { timeout: 15_000 }).toBe(0);
    ledger = await readLedger(clientId);
    const reversal = ledger.entries.find((e) => e.entry_type === 'reversal');
    expect(reversal?.quantity).toBe(-2);
    expect(reversal?.reverses_ledger_id).toBe(granted?.id);
    await expect(page.getByRole('region', { name: 'Session ledger history' })).toContainText('Reversal');
  });

  test('an invalid manual quantity is refused and writes nothing', async ({ page }) => {
    test.setTimeout(60_000);
    const clientId = await createEnrolledClient();
    created.push(clientId);
    await openLedger(page, clientId);

    let posted = 0;
    await page.route(`**/api/pt-os/clients/${clientId}/pt-ledger/manual-credit`, (route) => {
      if (route.request().method() === 'POST') posted += 1;
      return route.continue();
    });

    await page.getByLabel('Manual sessions to add').fill('1.5');
    await page.getByRole('button', { name: 'Add manual credit' }).click();
    await expect(page.getByText('Enter a whole number of sessions (1 or more).')).toBeVisible({ timeout: 10_000 });

    await page.waitForTimeout(800);
    expect(posted, 'an invalid quantity never reaches the API').toBe(0);
    expect((await readLedger(clientId)).manual_balance).toBe(0);
  });

  test('term correction, pause/resume and a term adjustment update the term', async ({ page }) => {
    test.setTimeout(90_000);
    const clientId = await createEnrolledClient();
    created.push(clientId);
    await openLedger(page, clientId);

    const term = page.getByRole('article', { name: `Term ${PACKAGE_NAME}` });

    // Pause then resume the active term.
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: `Pause ${PACKAGE_NAME}` }).click();
    await expect(page.getByRole('button', { name: `Resume ${PACKAGE_NAME}` }))
      .toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await readLedger(clientId)).terms[0].status, { timeout: 15_000 }).toBe('paused');

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: `Resume ${PACKAGE_NAME}` }).click();
    await expect(page.getByRole('button', { name: `Pause ${PACKAGE_NAME}` }))
      .toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await readLedger(clientId)).terms[0].status, { timeout: 15_000 }).toBe('active');

    // Correct the end date and add two sessions, with a required reason.
    const correctedEnd = studioDay(39);
    await page.getByRole('button', { name: `Correct ${PACKAGE_NAME}` }).click();
    await expect(term.getByLabel('New end date')).toBeVisible();
    await term.getByLabel('New end date').fill(correctedEnd);
    await term.getByLabel(/Session change/).fill('2');
    await term.getByLabel('Reason (required)').fill('E2E correction');
    await term.getByRole('button', { name: 'Save correction' }).click();
    await expect(term.getByLabel('Reason (required)')).toBeHidden({ timeout: 15_000 });

    await expect.poll(async () => {
      const t = (await readLedger(clientId)).terms[0];
      return `${t.valid_until}:${t.remaining}`;
    }, { timeout: 15_000 }).toBe(`${correctedEnd}:10`);
    const afterCorrection = await readLedger(clientId);
    const correction = afterCorrection.entries.find((e) => e.entry_type === 'adjustment');
    expect(correction?.quantity).toBe(2);
    expect(correction?.term_id).toBe(afterCorrection.terms[0].id);
    expect(correction?.note).toBe('Correction: E2E correction');

    // Negative adjustment against the term, confirmed in the browser.
    const adjust = page.getByRole('region', { name: 'Adjust session credits' });
    await adjust.getByLabel('Apply to').selectOption({ label: `${PACKAGE_NAME} (active)` });
    await adjust.getByLabel(/Credit change/).fill('-1');
    await adjust.getByLabel('Note', { exact: true }).fill('E2E term adjustment');
    page.once('dialog', (dialog) => dialog.accept());
    await adjust.getByRole('button', { name: 'Apply adjustment' }).click();
    await expect(adjust.getByLabel(/Credit change/)).toHaveValue('', { timeout: 15_000 });

    await expect.poll(async () => (await readLedger(clientId)).terms[0].remaining, { timeout: 15_000 }).toBe(9);
    const afterAdjust = await readLedger(clientId);
    const termAdjust = afterAdjust.entries.find((e) => e.note === 'E2E term adjustment');
    expect(termAdjust?.entry_type).toBe('adjustment');
    expect(termAdjust?.quantity).toBe(-1);
    expect(termAdjust?.term_id).toBe(afterAdjust.terms[0].id);
  });

  test('the studio policy saves validated carry-forward and grace values', async ({ page }) => {
    test.setTimeout(90_000);
    const original = await readPolicy();
    const clientId = await createEnrolledClient();
    created.push(clientId);
    try {
      await openLedger(page, clientId);
      const policySection = page.getByRole('region', { name: 'Session ledger policy' });
      await page.locator('summary').filter({ hasText: 'Studio ledger policy' }).click();
      await expect(policySection.getByLabel('Unused sessions at renewal')).toBeVisible();

      // Invalid cap is refused client-side and the stored policy is untouched.
      await policySection.getByLabel('Unused sessions at renewal').selectOption('capped');
      await policySection.getByLabel('Carry-forward cap (sessions)').fill('0');
      await policySection.getByLabel('Grace period after expiry (days)').fill('7');
      await policySection.getByRole('button', { name: 'Save policy' }).click();
      await expect(page.getByText('Carry-forward cap must be a whole number of sessions (1 or more).'))
        .toBeVisible({ timeout: 10_000 });
      expect(await readPolicy()).toEqual(original);

      // A valid policy saves through the API and survives a reload.
      await policySection.getByLabel('Carry-forward cap (sessions)').fill('5');
      await policySection.getByLabel('Paused days extend validity').check();
      await policySection.getByRole('button', { name: 'Save policy' }).click();
      await expect.poll(async () => {
        const p = await readPolicy();
        return `${p.carry_forward_mode}:${p.carry_forward_cap_sessions}:${p.grace_period_days}:${p.pause_extends_validity}`;
      }, { timeout: 15_000 }).toBe('capped:5:7:true');

      await openLedger(page, clientId);
      const reloaded = page.getByRole('region', { name: 'Session ledger policy' });
      await page.locator('summary').filter({ hasText: 'Studio ledger policy' }).click();
      await expect(reloaded.getByLabel('Unused sessions at renewal')).toHaveValue('capped');
      await expect(reloaded.getByLabel('Carry-forward cap (sessions)')).toHaveValue('5');
      await expect(reloaded.getByLabel('Grace period after expiry (days)')).toHaveValue('7');
      await expect(reloaded.getByLabel('Paused days extend validity')).toBeChecked();
    } finally {
      const restored = await apiPut('/api/pt-os/pt-ledger/policy', token, original);
      expect(restored.status, JSON.stringify(restored.body)).toBe(200);
    }
  });
});
