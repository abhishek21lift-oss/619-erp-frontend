// Which KPIs the PT-OS dashboard shows, and which series each one carries.
//
// ── What has been removed, and why it stays removed ───────────────────────
//
// Commission (what a studio owed its coaches) went with the multi-coach
// model: one studio is one trainer, so there is nobody to pay a commission
// to. Net Revenue was PT Revenue minus Commission — two cards already sitting
// either side of it. Consent Signed was the only thing on the dashboard
// reading /api/pt-os/informed-consent, so that request went with it.
// Outstanding was the same figure Today's Revenue shows as Pending one
// section below, with the people it is owed by and a link into the dues list
// attached; a tile that repeats a number answered better further down the
// page is a tile spent saying something twice.
//
// ── The assertion that matters most ───────────────────────────────────────
//
// A tile's sparkline and its percentage badge must belong to that tile's
// metric. Active Clients used to render the REVENUE series and revenue's
// month-on-month percentage: "Active Clients 42 ↑12%" was reporting revenue
// growth under a client count. Both numbers were true, neither was about
// clients, and nothing in the rendering could give it away.
//
// There is no client series on this endpoint, so the honest render is a bare
// number — which is exactly the state a well-meaning later change would
// "fix" by handing it the only series available. Hence the test below.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The dashboard mounts several data-dependent cards and a cold CI box has
// timed this file out at the 5 s default. The assertions still fail on their
// own query timeouts; this only stops the runner from killing the test first.
vi.setConfig({ testTimeout: 15_000 });

const requested: string[] = [];

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: { name: 'Abhishek Katiyar', organization_name: 'MY PT STUDIO' } }),
}));
vi.mock('@/components/ui', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const dashData = {
  active_pt_clients: 12,
  expired_clients: 3,
  clients_with_balance: 2,
  total_monthly_pt_revenue: 90000,
  total_monthly_commission: 20000,
  total_outstanding: 15000,
  trainers: [],
  setup: null as null | { clients_added: number; intake_complete: number; plan_assigned: number },
  // Three months, which is the floor for drawing a sparkline at all — see
  // "too few months to be a shape" below.
  revenueTrend: [
    { label: 'May', month: '2026-05', revenue: 70000, incentives: 16000 },
    { label: 'Jun', month: '2026-06', revenue: 80000, incentives: 18000 },
    { label: 'Jul', month: '2026-07', revenue: 90000, incentives: 20000 },
  ],
};

const opsData = {
  today_sessions: [], today_unscheduled: [], renewals_due: [], overdue_payments: [],
  session_stats: { this_month_total: 0, this_month_completed: 0, last_month_completed: 0, last_month_completed_to_date: 0 },
  trainer_sessions: [],
};

vi.mock('@/lib/http', () => ({
  default: (url: string) => {
    requested.push(url);
    if (url.startsWith('/api/pt-os/dashboard/ops')) return Promise.resolve({ data: opsData });
    if (url.startsWith('/api/pt-os/dashboard')) return Promise.resolve({ data: dashData });
    return Promise.resolve({ data: [] });
  },
}));

import PtOsDashboard from '@/components/dashboards/PtOsDashboard';

/** The secondary board is lazy: open it before asserting anything inside. */
async function openMore() {
  const details = (await screen.findByText('More today')).closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
}

const FULL_TREND = [...dashData.revenueTrend];

describe('PT-OS dashboard KPIs', () => {
  beforeEach(() => {
    requested.length = 0;
    // The first-run test changes these; every other test expects a studio
    // with clients.
    dashData.active_pt_clients = 12;
    dashData.expired_clients = 3;
    dashData.setup = null;
    // One test trims the series to prove the floor; put it back.
    dashData.revenueTrend = [...FULL_TREND];
    // And the session-stats test below changes these.
    opsData.session_stats = {
      this_month_total: 0, this_month_completed: 0,
      last_month_completed: 0, last_month_completed_to_date: 0,
    };
    // The pending-client test books a session; put the day back.
    opsData.today_sessions = [];
  });

  it('shows the three metrics that are on every screen size', async () => {
    render(<PtOsDashboard />);
    const hrefs: Record<string, string> = {
      'Active Clients': '/pt-os/clients?status=active',
      'PT Revenue': '/insights/revenue',
      'Active Share': '/insights/renewal',
    };
    for (const [label, href] of Object.entries(hrefs)) {
      // The dashboard's first paint waits on three fetches; 1s is the
      // library default, not a product requirement, and this file renders
      // the whole page per test. 5s keeps it deterministic under load.
      const text = await screen.findByText(label, undefined, { timeout: 5000 });
      // Keyboard-operable: the tile is a real link, not a click-only div.
      expect(text.closest('a')?.getAttribute('href')).toBe(href);
    }
  });

  it('shows a first-run card instead of zero-value month cards', async () => {
    dashData.active_pt_clients = 0;
    dashData.expired_clients = 0;
    render(<PtOsDashboard />);

    expect(await screen.findByText('No active clients yet')).toBeTruthy();
    expect(screen.getByText('0 of 3 done')).toBeTruthy();
    expect(screen.getByRole('link', { name: /add your first client/i }).getAttribute('href'))
      .toBe('/pt-os/new-client');
    expect(screen.queryByText('Key Metrics')).toBeNull();
    expect(screen.queryByText('Active Clients')).toBeNull();
    expect(screen.queryByText('Money')).toBeNull();
  });

  it('ticks the setup steps the studio has actually finished', async () => {
    dashData.active_pt_clients = 0;
    dashData.expired_clients = 0;
    dashData.setup = { clients_added: 1, intake_complete: 1, plan_assigned: 0 };
    render(<PtOsDashboard />);

    expect(await screen.findByText('2 of 3 done')).toBeTruthy();
    // The finished rows say so; the remaining one is still numbered.
    expect(screen.getAllByText(/— done/)).toHaveLength(2);
    expect(screen.getByText('3. Build and assign a plan')).toBeTruthy();
    // The primary action moves from "add" to "finish", and no longer offers
    // a second "Open Clients" link that says the same thing.
    expect(screen.getByRole('link', { name: /finish enrolment/i }).getAttribute('href'))
      .toBe('/pt-os/clients?status=pending');
    expect(screen.queryByRole('link', { name: /add your first client/i })).toBeNull();
  });

  it('replaces the checklist with the one remaining step when setup is done', async () => {
    dashData.active_pt_clients = 0;
    dashData.expired_clients = 0;
    dashData.setup = { clients_added: 1, intake_complete: 1, plan_assigned: 1 };
    render(<PtOsDashboard />);

    expect(await screen.findByText('Setup complete')).toBeTruthy();
    expect(screen.queryByText('0 of 3 done')).toBeNull();
    expect(screen.queryByText('Build and assign a plan')).toBeNull();
    expect(screen.getByRole('link', { name: /enrol in pt/i }).getAttribute('href'))
      .toBe('/pt-os/clients?status=pending');
  });

  it('keeps today when a pending client has a booked session', async () => {
    // `active_pt_clients` counts clients whose PT term has started, so a
    // pending client is not in it. Their booked appointment is still real
    // work: the setup card must not replace the day.
    dashData.active_pt_clients = 0;
    dashData.expired_clients = 0;
    opsData.today_sessions = [{
      id: 's1', status: 'scheduled',
    }] as typeof opsData.today_sessions;
    render(<PtOsDashboard />);

    expect(await screen.findByText(/Today.s Sessions/i)).toBeTruthy();
    expect(screen.queryByText('No active clients yet')).toBeNull();
    // The month still has nothing to report.
    expect(screen.queryByText('Key Metrics')).toBeNull();
  });

  it('fills the mobile KPI grid instead of leaving an orphan', async () => {
    // Three cards in a two-column grid left the third alone on its own row,
    // which reads as a missing fourth. Active Clients spans the row on
    // phones and tablets; the aspect override keeps that wide tile from
    // becoming a 6:5 slab.
    render(<PtOsDashboard />);
    const card = (await screen.findByText('Active Clients')).closest('.group');
    expect(card!.className).toContain('col-span-2');
    expect(card!.className).toContain('aspect-auto');

    // On a desktop the tile is ~390px wide, so 6:5 turned it into ~330px of
    // white around one number. The three metrics are a compact strip there.
    expect(card!.className).not.toContain('lg:aspect-[6/5]');
    const revenue = (await screen.findByText('PT Revenue')).closest('.group');
    expect(revenue!.className).toContain('lg:aspect-auto');
    expect(revenue!.className).toContain('lg:min-h-[140px]');
  });

  it('compares session activity with the same point last month, and says so', async () => {
    // 40 sessions so far this month against 10 by the same day last month is
    // +300%. Comparing 40 with last month's FULL 90 is the bug this replaced:
    // a normal start to a month read as a verdict on the whole month.
    opsData.session_stats = {
      this_month_total: 60, this_month_completed: 40,
      last_month_completed: 90, last_month_completed_to_date: 10,
    };
    render(<PtOsDashboard />);
    await openMore();
    expect(await screen.findByText('vs same point last mo.')).toBeTruthy();
    expect(screen.getByText('300%')).toBeTruthy();
  });

  it('does not call the active/expired snapshot Retention', async () => {
    // The tile shows active / (active + expired) — a snapshot of who is
    // currently on a package. That is not retention and it is not a renewal
    // rate: neither figure knows whether anyone whose package ENDED came
    // back, which is the only question either word answers. Labelled
    // Retention, a studio with no renewals at all reads a healthy number.
    //
    // True renewal conversion is renewed_of_cohort / expired_cohort, served
    // by the Metric Engine, and the tile's sub-label points at the screen
    // that shows it.
    render(<PtOsDashboard />);
    const tile = await screen.findByText('Active Share');
    expect(screen.queryByText('Retention')).toBeNull();
    expect(screen.queryByText('Renewal Rate')).toBeNull();
    expect(tile.closest('.group')!.textContent).toMatch(/true renewal on Insights/i);
  });

  it('no longer offers advice under the revenue split', async () => {
    // "₹10,000 can be collected from 1 member" sat under Today's Revenue,
    // restating the two figures directly above it as a sentence. The card
    // already says what was collected, what is pending, and from how many
    // members; the strip was the same facts a second time in prose.
    render(<PtOsDashboard />);
    await screen.findByText('Active Clients');
    expect(screen.queryByText(/can be collected from/i)).toBeNull();
    expect(screen.queryByText(/Nothing outstanding/i)).toBeNull();
    expect(screen.queryByText(/No payments yet today/i)).toBeNull();
  });

  it('no longer shows Outstanding', async () => {
    render(<PtOsDashboard />);
    await screen.findByText('Active Clients');
    expect(screen.queryByText('Outstanding')).toBeNull();
  });

  it('shows no Commission card, on any screen', async () => {
    render(<PtOsDashboard />);
    await screen.findByText('Active Clients');
    expect(screen.queryByText('Commission')).toBeNull();
  });

  it('does not hide any of the metrics that should stay on desktop', async () => {
    render(<PtOsDashboard />);
    for (const label of ['Active Clients', 'PT Revenue', 'Active Share']) {
      const card = (await screen.findByText(label)).closest('.group');
      expect(card!.className).not.toMatch(/lg:hidden/);
    }
  });

  it('gives a tile a sparkline only when the series is its own', async () => {
    // revenueTrend is the ONLY series this endpoint carries, and it is
    // revenue's. PT Revenue may draw it; Active Clients and Active Share have
    // no series of their own and must draw nothing.
    render(<PtOsDashboard />);
    const bars = async (label: string) => {
      const card = (await screen.findByText(label)).closest('.group');
      return card!.querySelector('[role="img"]');
    };

    expect(await bars('PT Revenue')).not.toBeNull();
    expect(await bars('Active Clients')).toBeNull();
    expect(await bars('Active Share')).toBeNull();
  });

  it('labels the sparkline it does draw with its own metric', async () => {
    // The accessible name is the guard against the two series being swapped:
    // both are six numbers in a row and look identical.
    render(<PtOsDashboard />);
    const card = (await screen.findByText('PT Revenue')).closest('.group');
    const chart = card!.querySelector('[role="img"]');
    expect(chart!.getAttribute('aria-label')).toMatch(/^PT Revenue,/);
    // dashData's revenue series, not its incentives series.
    expect(chart!.getAttribute('aria-label')).toContain('70000, 80000, 90000');
  });

  it('ends every card on the same band, charted or not', async () => {
    // The grid stretches the cards to one height. One of them has a series
    // and the others never will, so without a matching band on the others the
    // row's bottom edge is level only by accident — and the ones without read
    // as a number floating in a pool of white, which is how they looked
    // before this.
    render(<PtOsDashboard />);
    await screen.findByText('Active Clients');
    for (const label of ['Active Clients', 'PT Revenue', 'Active Share']) {
      const card = (await screen.findByText(label)).closest('.group');
      expect(card!.querySelectorAll('[data-kpi-foot]'), `${label}'s foot`).toHaveLength(1);
    }
  });

  it('draws no sparkline at all on too few months to be a shape', async () => {
    // Two months render as two half-width slabs — one pale, one solid. That
    // is not a sparkline, it is a broken-looking pair of blocks, and it is
    // what every studio in its second month was shown. A shape needs three
    // readings before it is one.
    dashData.revenueTrend = dashData.revenueTrend.slice(-2);
    render(<PtOsDashboard />);
    const card = (await screen.findByText('PT Revenue')).closest('.group');
    expect(card!.querySelector('[role="img"]')).toBeNull();
    // The card still ends on the same band, so the grid stays level.
    expect(card!.textContent).toContain('₹90K');
  });

  it('gives Active Clients no percentage badge either', async () => {
    // The badge came from the same wrong series. A number with nothing under
    // it and nothing beside it is the honest render.
    render(<PtOsDashboard />);
    const card = (await screen.findByText('Active Clients')).closest('.group');
    expect(card!.textContent).not.toMatch(/%/);
  });

  it('no longer shows Net Revenue or Consent Signed', async () => {
    render(<PtOsDashboard />);
    // Wait for the grid to actually be on screen, so this cannot pass simply
    // because nothing has rendered yet.
    await screen.findByText('Active Clients');
    expect(screen.queryByText('Net Revenue')).toBeNull();
    expect(screen.queryByText('Consent Signed')).toBeNull();
  });

  it('stops fetching the consent list it no longer displays', async () => {
    render(<PtOsDashboard />);
    await screen.findByText('Active Clients');
    await waitFor(() => expect(requested.length).toBeGreaterThan(0));
    expect(requested.some((u) => u.includes('informed-consent'))).toBe(false);
  });
});

// ── The active/expired ratio, and the one thing it is allowed to be ───────
//
// `active / (active + expired)` is a snapshot of who currently holds a
// package. It is not retention and it is not a renewal rate: neither it nor
// anything derived from it knows whether a client whose package ENDED came
// back, which is the only question either word answers. It also cannot fall
// below 50% while a studio keeps enrolling, because every new client lands in
// its numerator — so it trends with growth, not loyalty.
//
// Labelled honestly on its own tile, it is a fine number. The failure mode is
// it leaking somewhere that implies more: this file used to carry a
// `healthScore()` blending it at 35% weight into a 0-100 "Excellent / Healthy
// / At Risk" verdict. That function and its HealthRing were dead — never
// called, from the commit that introduced them — so nobody ever saw the wrong
// verdict, but the arithmetic sat there waiting to be wired up.
//
// True renewal conversion (renewed_of_cohort / expired_cohort, windowed, null
// when no term came up) is canonical in /api/insights/renewals and rendered on
// /insights/renewal. The dashboard must read it, never re-derive it.

describe('the active/expired ratio stays a labelled snapshot', () => {
  const SRC = readFileSync(
    join(process.cwd(), 'src', 'components', 'dashboards', 'PtOsDashboard.tsx'),
    'utf8',
  );
  /** The file with its comments stripped — assertions below are about the
   *  code, and prose explaining why a name is wrong must not read as the
   *  name being used. */
  const CODE = SRC
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  it('is computed exactly once', () => {
    // Once, for the Active Share tile. A second occurrence is a second
    // definition of the same thing, which is how the first one drifted.
    const uses = CODE.match(/active_pt_clients\s*\/\s*\(\s*d?\.?active_pt_clients/g) || [];
    expect(uses).toHaveLength(1);
  });

  it('never feeds a composite score or a health verdict', () => {
    expect(CODE).not.toMatch(/healthScore/);
    expect(CODE).not.toMatch(/HealthRing/);
    // The verdict words that score rendered. Any of them reappearing means
    // somebody is grading a studio again, and the ratio is the ingredient
    // nearest to hand.
    for (const verdict of ['Focus Needed', 'At Risk', 'Excellent']) {
      expect(CODE).not.toContain(verdict);
    }
  });

  it('is never called retention or a renewal rate in this file', () => {
    // Including identifiers: `retentionPct` was an alias for exactly this
    // ratio, and the name is what made it look like an answer to a question
    // it cannot answer. Comments are stripped first — the file explains at
    // length why this is NOT retention, and saying so is not using the name.
    expect(CODE).not.toMatch(/retention/i);
    expect(CODE).not.toMatch(/renewal[ _]?rate/i);
  });
});

// ── The tiles are surfaces again; the hero owns the colour ────────────────
//
// They were four saturated gradient fills with white printed on them. That
// inverted figure and ground on four cards at once: the loudest colour on the
// dashboard was a grid, and the hero had to compete with it. The approved
// design spends the colour on the hero and the goal ring and gives every tile
// a white surface — label, one figure, and a foot band the grid can line up.
//
// The arithmetic that guarded the old fills (white had to clear 4.5:1 at both
// ends of every gradient) went with the gradients. What replaces it is the
// direction itself: a tile may not paint its own background.

describe('the KPI tiles are surfaces, not fills', () => {
  it('gives every tile the card surface instead of a gradient', async () => {
    render(<PtOsDashboard />);
    for (const label of ['Active Clients', 'PT Revenue', 'Active Share']) {
      const card = (await screen.findByText(label)).closest('.group') as HTMLElement;
      expect(card.style.background, `${label} background`).toBe('');
      expect(card.className).toContain('bg-[var(--bg-card)]');
    }
  });
});
