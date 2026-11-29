# Member Daily Check-in Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a 10-second recovery check-in on member Home that saves into the existing daily journal and shows the last seven logged days.

**Architecture:** Frontend-only. One client component loads `GET /api/me/progress?days=7`, seeds Energy / Soreness / Sleep from today's journal row, and posts only the values the member set to `POST /api/me/habits`. The backend already merges partial values into an existing day, so nothing else is touched.

**Tech Stack:** Next.js App Router, React, TypeScript, Tailwind utilities, lucide-react, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-13-member-daily-checkin-design.md`

## Global Constraints

- No backend, API, auth, or dependency changes.
- Neutral surface only: `--bg-card`, `--border`, `MC` text tokens. No gradients, no saturated fill except the active chip and the primary button (`MC.primary`, white text).
- Every control is at least 44px; labels are visible, not placeholder-only; chips use `aria-pressed`.
- No motion and no gamification (no streak, badge, confetti, "don't break the chain").
- Save only values the member set. Never send `null` for a field — it would erase what the journal page saved.
- Send `log_date` only when the server's `today` is known; omit it after a failed read so the server picks the organisation's date.
- Copy is fixed: title `Daily check-in`, error `Couldn't save. Check your connection and try again.`, sleep error `Enter sleep between 0 and 24 hours.`, count `Last 7 days · N logged`.
- Commit only if the user explicitly approves; stage only the files named in the task, never `git add -A` (the workspace has unrelated uncommitted changes).

## Review Focus

1. Read failure: the card must still accept a check-in with no prefill, and the count must be hidden rather than shown as zero.
2. Save failure: values stay on screen, no "Logged today" summary, and the seven-day count does not increment.
3. Partial save: a member who logged water, steps or notes on the journal page must not lose them when the card saves only energy.
4. Timezone: `log_date` comes from the server's `today`; when the read failed it is omitted, and the server decides the date.
5. Invalid sleep: 30, a negative number, or text is refused with a visible message before any request.

Each line has a test in Task 1 except 2 and 4, which are covered by the save-failure and read-failure tests named below.

---

### Task 1: DailyCheckin component

**Files:**
- Create: `src/components/member/DailyCheckin.tsx`
- Create: `src/__tests__/member-daily-checkin.test.tsx`

**Interfaces:**
- Produces: `export default function DailyCheckin(): React.ReactElement` — no props.
- Consumes: `api.me.progress({ days: 7 })` → `{ data: ProgressDashboard }`; `api.me.saveHabit(body: Record<string, unknown>)` → `{ data: ProgressHabitLog }`; `triggerHaptic(8)` from `@/components/common/PullToRefresh/utils`; `MC` from `./MemberUI`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/__tests__/member-daily-checkin.test.tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const apiMocks = vi.hoisted(() => ({ progress: vi.fn(), saveHabit: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { me: { progress: apiMocks.progress, saveHabit: apiMocks.saveHabit } },
}));

const hapticMock = vi.hoisted(() => ({ triggerHaptic: vi.fn() }));
vi.mock('@/components/common/PullToRefresh/utils', () => ({ triggerHaptic: hapticMock.triggerHaptic }));

import DailyCheckin from '@/components/member/DailyCheckin';

const TODAY = '2026-11-13';

function dashboard(log: Record<string, unknown> | null = null, loggedDays = 5) {
  return { data: { today: TODAY, habits: { today: { log }, last_7_days: { logged_days: loggedDays } } } };
}

const todayLog = (over: Record<string, unknown> = {}) => ({
  log_date: TODAY, energy_level: 3, soreness_level: 2, sleep_hours: 7.5, water_ml: 2000, ...over,
});

beforeEach(() => {
  apiMocks.progress.mockReset().mockResolvedValue(dashboard());
  apiMocks.saveHabit.mockReset().mockResolvedValue({ data: todayLog({ energy_level: 4 }) });
  hapticMock.triggerHaptic.mockReset();
});

describe('DailyCheckin', () => {
  it('saves only what the member set', async () => {
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    await waitFor(() => expect(apiMocks.saveHabit).toHaveBeenCalledWith({
      log_date: TODAY, energy_level: 4,
    }));
    expect(hapticMock.triggerHaptic).toHaveBeenCalledWith(8);
  });

  it('shows the day already logged, without zeroing fields the card does not own', async () => {
    apiMocks.progress.mockResolvedValue(dashboard(todayLog(), 5));
    render(<DailyCheckin />);
    expect(await screen.findByText('Logged today · Energy 3 · Soreness 2 · 7.5 h sleep')).toBeTruthy();
    expect(screen.getByText('Last 7 days · 5 logged')).toBeTruthy();
    expect(screen.queryByText(/0 h sleep/)).toBeNull();
  });

  it('stays usable when the read fails, and omits the date it never learned', async () => {
    apiMocks.progress.mockRejectedValue(new Error('offline'));
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    await waitFor(() => expect(apiMocks.saveHabit).toHaveBeenCalledWith({ energy_level: 2 }));
    expect(screen.queryByText(/Last 7 days/)).toBeNull();
  });

  it('keeps the values and does not claim success when the save fails', async () => {
    apiMocks.saveHabit.mockRejectedValue(new Error('offline'));
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(await screen.findByText("Couldn't save. Check your connection and try again.")).toBeTruthy();
    expect(within(energy).getByRole('button', { name: '4' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/^Logged today/)).toBeNull();
  });

  it('counts the new day only after the first save succeeds', async () => {
    apiMocks.progress.mockResolvedValue(dashboard(null, 4));
    apiMocks.saveHabit.mockResolvedValue({ data: todayLog({ energy_level: 4 }) });
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(await screen.findByText('Last 7 days · 5 logged')).toBeTruthy();
  });

  it('refuses a sleep value outside 0 to 24', async () => {
    render(<DailyCheckin />);
    fireEvent.change(await screen.findByLabelText('Sleep'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(await screen.findByText('Enter sleep between 0 and 24 hours.')).toBeTruthy();
    expect(apiMocks.saveHabit).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/member-daily-checkin.test.tsx`
Expected: FAIL — `Failed to resolve import "@/components/member/DailyCheckin"`.

- [ ] **Step 3: Implement `DailyCheckin` in `src/components/member/DailyCheckin.tsx`**

`'use client'`, default export, no props. State: `log`, `today`, `loggedDays`, `loading`, `editing`, `energy`, `soreness`, `sleep` (string), `saving`, `error`.

On mount, `api.me.progress({ days: 7 })`:
- `setToday(data.today)`; `setLoggedDays(data.habits.last_7_days.logged_days)`.
- `const l = data.habits.today.log`; `setLog(l)`; if `l`, seed `energy` (`l.energy_level`), `soreness` (`l.soreness_level`), `sleep` (`l.sleep_hours == null ? '' : String(l.sleep_hours)`), and `setEditing(false)`.
- On rejection: `setLoading(false)` only — the card renders empty and usable, count hidden.

Save handler:
- If `!hasAny` (all three empty), return.
- Parse sleep: empty → `null`; otherwise `Number(sleep)`. If not finite, `< 0`, or `> 24`, set the fixed sleep error and return.
- Build `body`: `log_date` only if `today`; then only non-null `energy_level`, `soreness_level`, `sleep_hours`.
- `setSaving(true)`; on success set `log` from the response, increment `loggedDays` by one only when the previous `log` was null, `setEditing(false)`, clear error, `triggerHaptic(8)`.
- On failure set the fixed save error; keep values and stay editable.

Render:
- While `loading`: one `aria-hidden` card-shaped block with `h-[220px]`, `rounded-[18px]`, `var(--bg-subtle)`.
- Header: `Daily check-in` and, when known, the date formatted from `today` as `Fri, 13 Nov` using `timeZone: 'UTC'`.
- When `!editing && log`: summary line `Logged today` plus ` · ` joined parts (`Energy {n}`, `Soreness {n}`, `{sleep} h sleep`) for the fields that are set; if none are set the line is just `Logged today`. An `Edit` button (`type="button"`, 44px) sets `editing`.
- When editing: two chip groups and a sleep field.
  - Energy: `role="group"`, `aria-label="Energy, 1 low to 5 high"`, five 44px buttons labelled `1`–`5`, `aria-pressed={energy === n}`, tapping the selected value clears it. Soreness mirrors it with `aria-label="Soreness, 1 low to 5 high"`.
  - Sleep: visible `<label htmlFor="daily-sleep">Sleep</label>`, `<input id="daily-sleep" type="number" inputMode="decimal" min={0} max={24} step={0.5}>` and a trailing `h`. The label text must be exactly `Sleep` so the test can find it.
  - Save button: `Save check-in` when `log` is null, `Update check-in` when it is not; disabled when nothing is set or `saving`.
  - Error paragraph rendered with `role="alert"` when set.
- Footer always when `loggedDays != null`: seven `aria-hidden` segments, first `loggedDays` filled with `MC.primary` and the rest `var(--bg-subtle)`, then the text `Last 7 days · {loggedDays} logged`.
- `More details` link to `/member/habits`, 44px.

Surface: `rounded-[18px]`, `padding: 16px`, `background: var(--bg-card)`, `border: 1px solid var(--border)`. Inactive chip `var(--bg-subtle)` with `MC.ink`; active chip `MC.primary` with white text. Primary button `MC.primary`, white, `rounded-[14px]`, `active:scale-[0.98]`, `disabled:opacity-50`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/member-daily-checkin.test.tsx`
Expected: PASS — 6 tests.

- [ ] **Step 5: Typecheck and lint**

Run: `npm run typecheck && npx eslint src/components/member/DailyCheckin.tsx src/__tests__/member-daily-checkin.test.tsx`
Expected: no errors.

- [ ] **Step 6: Commit (only if approved)**

```bash
git add src/components/member/DailyCheckin.tsx src/__tests__/member-daily-checkin.test.tsx
git commit -m "feat(member): add a daily check-in card"
```

---

### Task 2: Surface it on Home

**Files:**
- Modify: `src/app/(bare)/member/dashboard/page.tsx`
- Create: `src/__tests__/member-dashboard-checkin-wiring.test.ts`

**Interfaces:**
- Consumes: `DailyCheckin` default export from Task 1.

- [ ] **Step 1: Write the failing test**

```ts
// src/__tests__/member-dashboard-checkin-wiring.test.ts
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/__tests__/member-dashboard-checkin-wiring.test.ts`
Expected: FAIL — the import line is absent and `at` is `-1`.

- [ ] **Step 3: Import and render it**

Add `import DailyCheckin from '@/components/member/DailyCheckin';` with the other member component imports, and render `<DailyCheckin />` directly after `<HomeActions />` and before `<FeedbackPrompt />`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/__tests__/member-dashboard-checkin-wiring.test.ts`
Expected: PASS — 1 test.

- [ ] **Step 5: Typecheck and lint**

Run: `npm run typecheck && npx eslint "src/app/(bare)/member/dashboard/page.tsx" src/__tests__/member-dashboard-checkin-wiring.test.ts`
Expected: no errors.

- [ ] **Step 6: Manual check**

Run `npm run dev`, open `/member/dashboard` at 390px in Light and Dark. Confirm: Energy only save shows the summary; reload keeps it; Edit prefills; a simulated offline read still shows the controls; focus rings are visible; nothing overflows.

- [ ] **Step 7: Commit (only if approved)**

```bash
git add "src/app/(bare)/member/dashboard/page.tsx" src/__tests__/member-dashboard-checkin-wiring.test.ts
git commit -m "feat(member): surface the daily check-in on home"
```
