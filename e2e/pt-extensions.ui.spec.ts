import { test, expect } from '@playwright/test';
import { apiDelete, apiGet, apiPatch, apiPost, apiToken, gotoApp } from './helpers/session';

/**
 * Journey — giving PT clients their days back.
 *
 * Two ways in: "Extend period" on one client's profile, and the closure tool
 * that previews every overlapping term before extending them all. The
 * assertions read the extension rows and the client's end date back from the
 * API, because the claim is that time actually moved — not that a toast said so.
 */

type Client = { id: string; name: string; pt_end_date: string; status: string };
type Extension = {
  id: string;
  days: number;
  old_end_date: string;
  new_end_date: string;
  source: 'manual' | 'gym_closure';
  reason: string | null;
};
type Closure = {
  id: string;
  start_date: string;
  end_date: string;
  days: number;
  reason: string | null;
  clients_extended: number;
  total_days: number;
};

let seq = 0;
const uniqueName = (tag: string) => `E2E-EXT-${tag}-${Date.now().toString(36).toUpperCase()}-${++seq}`;
const uniqueMobile = () => `9${String(Date.now() + ++seq).slice(-9)}`;

function studioToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

test.describe('PT period extensions', () => {
  let token: string;
  const created: string[] = [];

  test.beforeEach(async () => {
    token = await apiToken();
  });

  test.afterAll(async () => {
    const t = await apiToken();
    for (const id of created) await apiDelete(`/api/pt-os/clients/${id}`, t);
  });

  async function createTermClient(tag: string, start: string, end: string): Promise<Client> {
    const name = uniqueName(tag);
    const res = await apiPost<{ data: { id: string } }>('/api/pt-os/clients', token, {
      name, mobile: uniqueMobile(), gender: 'female',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const id = res.body.data.id;
    created.push(id);

    const patched = await apiPatch<{ data: Client }>(`/api/pt-os/clients/${id}`, token, {
      pt_start_date: start, pt_end_date: end, duration_months: 1,
    });
    expect(patched.status, JSON.stringify(patched.body)).toBe(200);
    return { ...patched.body.data, id, name };
  }

  const extensionsFor = (id: string) =>
    apiGet<{ data: Extension[] }>(`/api/pt-os/clients/${id}/pt-extensions`, token)
      .then((b) => b.data);

  test('Extend period on a client profile moves their end date and records why', async ({ page }) => {
    const today = studioToday();
    const start = addDays(today, -10);
    const end = addDays(today, 10);
    const client = await createTermClient('MANUAL', start, end);

    await gotoApp(page, `/pt-os/clients/${client.id}`);
    const trigger = page.getByRole('button', { name: 'Extend period' });
    await expect(trigger).toBeVisible({ timeout: 25_000 });
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Extend PT period' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Days to add').fill('5');
    await dialog.getByLabel('Reason').fill('Studio closed for repairs');
    await dialog.getByRole('button', { name: 'Extend period' }).click();

    await expect(dialog).toHaveCount(0, { timeout: 15_000 });
    const expectedEnd = addDays(end, 5);
    await expect.poll(async () => {
      const b = await apiGet<{ data: Client }>(`/api/pt-os/clients/${client.id}`, token);
      return String(b.data.pt_end_date).slice(0, 10);
    }, { timeout: 15_000 }).toBe(expectedEnd);

    const rows = await extensionsFor(client.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      days: 5,
      old_end_date: end,
      new_end_date: expectedEnd,
      source: 'manual',
      reason: 'Studio closed for repairs',
    });
  });

  test('a gym closure previews the overlap and extends only the affected client', async ({ page }) => {
    const closures = await apiGet<{ data: Closure[] }>('/api/pt-os/pt-extensions/gym-closures', token);
    const taken = new Set(closures.data.map((g) => `${g.start_date}|${g.end_date}`));
    let closed = '2035-01-01';
    while (taken.has(`${closed}|${closed}`)) closed = addDays(closed, 1);

    const end = addDays(closed, 2);
    const client = await createTermClient('CLOSURE', closed, end);

    await gotoApp(page, '/pt-os/pt-extensions');
    await expect(page.getByRole('heading', { name: 'PT Period Extensions' }))
      .toBeVisible({ timeout: 25_000 });

    await page.getByLabel('Closed from').fill(closed);
    await page.getByLabel('Closed until').fill(closed);
    await page.getByLabel('Reason').fill('Renovation closure');
    await page.getByRole('button', { name: 'Preview affected clients' }).click();

    const preview = page.getByTestId('closure-preview');
    await expect(preview).toBeVisible({ timeout: 15_000 });
    await expect(preview.getByText(client.name)).toBeVisible();
    await expect(preview.getByText('+1 day')).toBeVisible();

    await preview.getByRole('button', { name: /^Extend 1 client$/ }).click();
    await expect(preview).toHaveCount(0, { timeout: 15_000 });

    const expectedEnd = addDays(end, 1);
    await expect.poll(async () => (await extensionsFor(client.id)).length, { timeout: 15_000 }).toBe(1);
    const [row] = await extensionsFor(client.id);
    expect(row).toMatchObject({
      days: 1,
      old_end_date: end,
      new_end_date: expectedEnd,
      source: 'gym_closure',
      reason: 'Renovation closure',
    });

    const after = await apiGet<{ data: Closure[] }>('/api/pt-os/pt-extensions/gym-closures', token);
    const closure = after.data.find((g) => g.start_date === closed && g.end_date === closed);
    expect(closure).toMatchObject({
      days: 1,
      reason: 'Renovation closure',
      clients_extended: 1,
      total_days: 1,
    });
  });
});
