# Member daily check-in — Release 2 design

Date: 2026-11-13
Status: approved
Scope: `619-erp-frontend` member portal only. No backend, API, dependency, or auth changes.

## Intent

Release 1 made the member profile feel native. Release 2 is for the other goal:
using the member app every day. A daily open needs a daily reason, and today the
only honest one that does not depend on the trainer creating new content is the
recovery journal — a feature that already exists at `/member/habits` but is
buried behind Profile → Daily journal.

This release puts a 10-second check-in on Home, above the fold, and shows the
member their last seven days. The full journal stays where it is.

## Goals

- A member can log how they feel today in under 10 seconds, from Home.
- The member sees their rolling seven-day logging as plain fact, not a game.
- Data lands in the existing journal (`client_habit_logs`) and is visible to the
  trainer exactly like a journal entry made on the journal page.
- One tap remains one tap: no new backend, no new dependency, no auth change.

## Non-goals

- **Push or WhatsApp reminders.** The cue outside the app is Release 3. The
  backend has `reminder_enabled` / `reminder_time` preferences but no job sends
  them yet; adding a scheduler, template and permission flow is its own project.
- **Gamification.** No day-streak, badges, confetti, or "don't break the chain".
  The seven-day count is a fact about the member, not a score.
- **A second journal.** The full journal page keeps every field; the Home card
  writes three of them and links to the rest.
- **Prefilling the weekly check-in** from daily data. The two stores stay
  separate for now.

## Approaches considered

1. **Daily brief only** (read-only summary of workout, recovery and messages).
   Cheap, but it adds no daily action; on a day with no new data there is
   nothing to open. Rejected.
2. **Push cue plus the check-in.** The strongest loop, but backend scheduling,
   templates and Android-only delivery make it a bigger project than the
   routine itself, and it must not ship before there is something worth
   opening for. Deferred to Release 3.
3. **10-second check-in on Home, frontend-only.** Reuses the journal API,
   including its merge-on-save behaviour, so a partial entry never erases
   earlier fields. **Chosen.**

## Design

### Entry point and placement

New `src/components/member/DailyCheckin.tsx`, rendered on
`/member/dashboard` directly after `<HomeActions />` and before
`<FeedbackPrompt />`: the member sees the workout button first on training
days, then the check-in.

### The card

- Neutral surface (`--bg-card`, `--border`), no gradient and no saturated fill.
- Header: "Daily check-in" and the server's date, e.g. "Fri, 13 Nov".
- Three inputs:
  - **Energy** — five 44px buttons, `aria-pressed`, labelled "Energy, 1 low to
    5 high". Scale matches the journal (1–5), not the weekly check-in (1–10).
  - **Soreness** — the same control, optional.
  - **Sleep** — one number input in hours (0–24, half-hour steps), optional.
- Primary **Save** button, 44px. Disabled until at least one value is set.
- One line under the card: "Last 7 days · N logged" with seven small segments,
  N from `progress.habits.last_7_days.logged_days`. A rolling window, labelled
  as such — not a Mon–Sun week, so it cannot drift with timezone or week start.
- "More details" link to `/member/habits` for water, steps, stress and notes.

After a successful save the card shows a summary instead of the inputs —
"Energy 4 · Soreness 2 · 7.5 h sleep" and a check mark — with an **Edit**
button that reopens the same controls, prefilled. A member who already logged
on the journal page sees the same summary; the fields the card does not own
(water, steps, notes) are never shown as zero or blank.

### Data

- Load, once: `api.me.progress({ days: 7 })`.
  - `today` gives the organisation's date; `habits.today.log` prefills the
    fields; `habits.last_7_days.logged_days` drives the segments.
- Save: `api.me.saveHabit({ log_date: today, energy_level?, soreness_level?,
  sleep_hours? })` with only the values the member set. The backend already
  merges partial values into an existing day, so this cannot erase water,
  steps or notes logged elsewhere.
- Read failure: the card still renders empty and remains usable; the segments
  are hidden, never drawn as zero. Save failure keeps the values and shows one
  inline message ("Couldn't save. Check your connection and try again.").
- Success: `triggerHaptic(8)` once, the same success haptic as photo save and
  password change. No toast — the card's own summary is the feedback.

### Constraints

- Every control is at least 44px; labels are visible, not placeholder-only.
- Text uses `MC.ink` / `MC.muted` and theme tokens, so both themes keep contrast.
- No motion, so reduced motion needs no special case. The card does not animate
  on load; Home already animates around it.
- Nothing depends on `MemberShell` internals, and no hover-only affordance.

## Files

- Create: `src/components/member/DailyCheckin.tsx`
- Modify: `src/app/(bare)/member/dashboard/page.tsx` (render after `HomeActions`)
- Create: `src/__tests__/member-daily-checkin.test.tsx`

## Verification

- `npx vitest run src/__tests__/member-daily-checkin.test.tsx`
- `npm run typecheck`
- `npx eslint src/components/member/DailyCheckin.tsx "src/app/(bare)/member/dashboard/page.tsx" src/__tests__/member-daily-checkin.test.tsx`
- Manual: 390px, Light and Dark, save with energy only, reload and confirm the
  summary, open Edit and confirm prefilled values, simulate a failed read and a
  failed save.
- No commit without explicit permission.

## Success

A member can log recovery in one tap from Home, and the card tells them how
many of the last seven days they have logged. Whether that changed daily opens
is visible from the same number; no analytics work is in scope.
