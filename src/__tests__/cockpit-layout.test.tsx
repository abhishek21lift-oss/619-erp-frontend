// The cockpit's section order, and what survives when the roster sweep fails.
//
// Order is the design: the day's schedule, then the one thing to do, then the
// client signals, then the month's KPIs, renewals and money (beside the day
// from lg, stacked in the same order on a phone), then the secondary board
// behind one disclosure. A reorder here is a product decision, so it is pinned
// in one place rather than inferred from source.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const { signalsMock } = vi.hoisted(() => ({ signalsMock: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: { name: 'Abhishek Katiyar', organization_name: 'MY PT STUDIO' } }),
}));
vi.mock('@/components/ui', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/lib/api', () => ({ api: { pt: { signals: signalsMock } } }));
vi.mock('@/lib/use-founder', () => ({ useFounder: () => 7 }));

const dashData = {
  active_pt_clients: 12, expired_clients: 3, clients_with_balance: 2,
  overdue_clients: 0, total_monthly_pt_revenue: 90000, total_outstanding: 15000,
  today_collected: 0, today_payments: 0, revenueTrend: [],
};
const opsData = {
  today_sessions: [], today_unscheduled: [], renewals_due: [], top_dues: [],
  session_stats: { this_month_total: 0, this_month_completed: 0, last_month_completed: 0, last_month_completed_to_date: 0 },
  trainer_sessions: [],
};

vi.mock('@/lib/http', () => ({
  default: (url: string) => {
    if (url.startsWith('/api/reports/revenue-target')) {
      return Promise.resolve({
        data: {
          period: '2026-08-01', target_amount: 100000, achieved: 40000,
          balance: 60000, surplus: 0, pct: 40, locked: false, can_set: true,
        },
      });
    }
    if (url.startsWith('/api/pt-os/dashboard/ops')) return Promise.resolve({ data: opsData });
    if (url.startsWith('/api/pt-os/dashboard')) return Promise.resolve({ data: dashData });
    return Promise.resolve({ data: [] });
  },
}));

import PtOsDashboard from '@/components/dashboards/PtOsDashboard';

const SWEEP = { clients: 3, active_clients: 3, clients_with_signals: 0, critical: 0, not_assessable: 0, clients_detail: [] };

/** The secondary board is lazy: open it before asserting anything inside. */
function openMore() {
  const details = screen.getByText('More today').closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  return details;
}

async function assertOrder(labels: (string | RegExp)[]) {
  // Each section has its own fetch. Waiting only for the first one made this
  // assertion race the rest; `findByText` waits for every label before the
  // order check, so a slow worker cannot turn a layout pass into a failure.
  const nodes = [];
  // Some labels render twice (mobile/desktop variants), so take the first node.
  for (const l of labels) nodes.push((await screen.findAllByText(l, undefined, { timeout: 10_000 }))[0]);
  for (let i = 0; i < nodes.length - 1; i++) {
    const rel = nodes[i].compareDocumentPosition(nodes[i + 1]);
    expect(
      rel & Node.DOCUMENT_POSITION_FOLLOWING,
      `${String(labels[i])} should render before ${String(labels[i + 1])}`,
    ).toBeTruthy();
  }
}

describe('hero header', () => {
  it('centers the studio welcome stack on the shared plum slab', async () => {
    const { container } = render(<PtOsDashboard />);
    const h1 = await screen.findByRole(
      'heading', { level: 1, name: 'MY PT STUDIO' }, { timeout: 3000 },
    );
    // Calm Rose hero: a centered stack on one plum slab, with a rose crest,
    // eyebrow, wordmark, founder chip and inline meta — no coin or layered
    // onyx billboard.
    const stack = h1.parentElement!;
    expect(stack.className).toContain('flex-col');
    expect(stack.className).toContain('items-center');
    expect(stack.className).toContain('text-center');
    expect(stack.querySelector('.hero-coin')).toBeNull();
    expect(container.querySelector('.hero-onyx-tilt')).toBeNull();
    for (const layer of ['hero-spec', 'hero-vignette', 'hero-grain', 'hero-hair-t', 'hero-hair-b', 'hero-bevel']) {
      expect(container.querySelector(`.${layer}`), layer).toBeNull();
    }
    const crest = stack.querySelector('.lucide-crown')?.parentElement as HTMLElement;
    expect(crest).toBeTruthy();
    expect(crest.className).toContain('rounded-full');
    expect(h1.className).toContain('text-[30px]');
    expect(h1.className).toContain('sm:text-[40px]');
    expect(stack.querySelector('.founder-badge')).toBeTruthy();
    const date = screen.getByText(/^[A-Za-z]+ · \d{2}-\d{2}-\d{4}$/);
    expect(date.closest('p')!.className).toContain('items-center');
  }, 30_000);
});

describe('cockpit section order', () => {
  beforeEach(() => {
    signalsMock.mockReset();
    signalsMock.mockResolvedValue({ data: SWEEP });
  });

  it('orders the day first, then the month, then the secondary board', async () => {
    render(<PtOsDashboard />);
    await screen.findByText('Active Clients', undefined, { timeout: 3000 });
    openMore();
    await assertOrder([
      /Today.s Sessions/i,
      'Do this next',
      'Client signals',
      'This Month',
      'Key Metrics',
      'Renewals due',
      'Money',
      'More today',
      'AI Coach',
      'Progress Radar',
    ]);
  }, 30_000);

  it('starts the day under the hero and keeps no second fixed layer', async () => {
    const { container } = render(<PtOsDashboard />);
    const today = await screen.findByText(/Today.s Sessions/i, undefined, { timeout: 3000 });
    // The four-action strip that sat between the hero and the day is gone.
    expect(screen.queryByRole('navigation', { name: 'Daily actions' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Record payment/i })).toBeNull();
    // Only the ambient wash is fixed. The old eleven-tile dock was a second
    // fixed layer that floated over the cards and swallowed clicks.
    expect(container.querySelectorAll('.fixed')).toHaveLength(1);
    expect(today).toBeTruthy();
  }, 30_000);

  it('pins the bento to one column before xl', async () => {
    const { container } = render(<PtOsDashboard />);
    await screen.findByText(/Today.s Sessions/i);
    const grid = container.querySelector('[class*="xl:grid-cols-12"]');
    expect(grid).toBeTruthy();
    // A bare `grid` below xl gets one auto track, sized to the widest card's
    // min-content (~448px) — wider than a 390px phone, so the shell clipped
    // the whole column. jsdom cannot measure that, so the class is pinned.
    expect(grid!.className).toContain('grid-cols-1');
  }, 30_000);

  it('keeps the secondary board behind one closed disclosure and mounts it on open', async () => {
    render(<PtOsDashboard />);
    const summary = await screen.findByText('More today');
    const details = summary.closest('details');
    expect(details).toBeTruthy();
    expect(details!.open).toBe(false);
    // Lazy: the fetching cards are not mounted while it is closed.
    expect(within(details!).queryByText('AI Coach')).toBeNull();
    openMore();
    expect(within(details!).getByText('AI Coach')).toBeTruthy();
    expect(within(details!).getByText('Progress Radar')).toBeTruthy();
    expect(within(details!).getByText('Session Activity')).toBeTruthy();
  }, 30_000);

  it('keeps the rest of the cockpit when the roster sweep fails', async () => {
    signalsMock.mockRejectedValue(new Error('sweep down'));
    render(<PtOsDashboard />);
    // A full cockpit render under a loaded machine can outrun findBy's
    // one-second default; the assertion is about presence, not speed.
    await screen.findByText(/roster check did not come back/i, undefined, { timeout: 3000 });
    expect(screen.getByText('Do this next')).toBeTruthy();
    expect(screen.getByText('Active Clients')).toBeTruthy();
  });
});
