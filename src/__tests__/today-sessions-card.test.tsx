// Today's Sessions, as it renders.
//
// The queue's ORDER is settled in today-queue.test.ts. What this file is
// about is what the card SAYS about the two rows it shows, because the two
// rows make two different promises:
//
//   ON THE FLOOR — this session has been started and not finished. It is the
//     person the trainer is standing in front of right now.
//   NEXT — the first one that has not been started.
//
// Getting this from the row's position instead of its state is the mistake
// worth guarding: the queue puts a running session first, so "row one is
// running" is false on every morning nobody has begun — which is most of
// them, and the card would tell a trainer somebody is mid-set when the gym is
// empty. The badge and the button label both follow from the same flag.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, back: vi.fn() }) }));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: { name: 'Abhishek', organization_name: 'MY PT STUDIO' } }),
}));
vi.mock('@/components/ui', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// The first render in this file pays for loading every chart and motion
// module; under a parallel run that alone outlives the 5s default.
vi.setConfig({ testTimeout: 15000 });

const client = (over: Record<string, unknown>) => ({
  assignment_id: 'a1',
  client_name: 'Client',
  client_photo: null,
  plan_id: 'p1',
  plan_name: 'Full Body',
  progress_pct: 0,
  planned_exercises: 2,
  start_time: null,
  source: 'programme',
  is_rest_day: false,
  session_id: null,
  session_status: null,
  ...over,
});

let roster: ReturnType<typeof client>[] = [];
let pending: Array<Record<string, unknown>> = [];
let pendingFails = false;
let rosterFails = false;
const baseTarget = {
  period: '2026-08-01', target_amount: 25000, achieved: 11111,
  balance: 13889, surplus: 0, pct: 44.4, locked: false, can_set: true,
};
let target = baseTarget;

vi.mock('@/lib/http', () => ({
  default: (url: string) => {
    if (url.startsWith('/api/pt-os/workout-log/pending-review')) {
      return pendingFails
        ? Promise.reject(new Error('review queue unavailable'))
        : Promise.resolve({ data: pending });
    }
    if (url.startsWith('/api/pt-os/workout-log/today')) {
      return rosterFails
        ? Promise.reject(new Error('roster unavailable'))
        : Promise.resolve({ data: { date: '2026-08-22', day_of_week: 'Saturday', clients: roster } });
    }
    if (url.startsWith('/api/reports/revenue-target')) return Promise.resolve({ data: target });
    if (url.startsWith('/api/pt-os/dashboard/ops')) return Promise.resolve({ data: {} });
    if (url.startsWith('/api/pt-os/dashboard')) {
      return Promise.resolve({ data: { active_pt_clients: 1, expired_clients: 0, trainers: [], revenueTrend: [] } });
    }
    return Promise.resolve({ data: [] });
  },
}));

import PtOsDashboard from '@/components/dashboards/PtOsDashboard';

/** The row containing a client's name, as an element to read labels off. */
const rowFor = async (name: string) => {
  // 10s rather than the 1s default: the FIRST dashboard render in this file
  // pays for loading every chart and motion module, and on a busy machine
  // that alone passes a second. What is asserted is the label, not the speed.
  //
  // The hero dock mirrors the first row, so the name is on the page twice;
  // pick the card's copy, which is the one inside a button.
  const labels = await screen.findAllByText(name, {}, { timeout: 10000 });
  const label = labels.find((el) => el.closest('button'));
  return label!.closest('button')!;
};

beforeEach(() => {
  push.mockReset();
  roster = [];
  pending = [];
  pendingFails = false;
  rosterFails = false;
  target = baseTarget;
});

describe('when somebody is mid-session', () => {
  beforeEach(() => {
    roster = [
      client({ client_id: 'run', client_name: 'Stuti Yadav', session_status: 'in_progress', start_time: '07:00' }),
      client({ client_id: 'next', client_name: 'Vipul Bhatia', start_time: '07:30' }),
    ];
  });

  it('says the running client is on the floor', async () => {
    render(<PtOsDashboard />);
    const row = await rowFor('Stuti Yadav');
    expect(row.textContent).toMatch(/on the floor/i);
    expect(row.textContent).not.toMatch(/next/i);
  });

  it('says the one behind them is next when it is a real booking', async () => {
    roster[1] = client({ client_id: 'next', client_name: 'Vipul Bhatia', start_time: '07:30', source: 'booked' });
    render(<PtOsDashboard />);
    const row = await rowFor('Vipul Bhatia');
    expect(row.textContent).toMatch(/next/i);
    expect(row.textContent).not.toMatch(/on the floor/i);
  });

  it('offers Resume for the open log and Start for the booked one not begun', async () => {
    // Pressing Start on a session already running is how a trainer ends up
    // with two logs for one workout.
    roster[1] = client({ client_id: 'next', client_name: 'Vipul Bhatia', start_time: '07:30', source: 'booked' });
    render(<PtOsDashboard />);
    expect((await rowFor('Stuti Yadav')).textContent).toMatch(/resume/i);
    expect((await rowFor('Vipul Bhatia')).textContent).toMatch(/start/i);
  });
});

describe('when nothing has been started', () => {
  beforeEach(() => {
    roster = [
      client({ client_id: 'a', client_name: 'Stuti Yadav', start_time: '07:00' }),
      client({ client_id: 'b', client_name: 'Vipul Bhatia', start_time: '07:30' }),
    ];
  });

  // These rows are programme days (the server's `source`), not booked
  // appointments. The card used to promote the first one to "Next" and offer
  // "Start" — a booking the studio never took, and the contradiction the
  // Next Best Action card reported a screen below as "unbooked".
  it('calls a programme day a programme day, not next', async () => {
    render(<PtOsDashboard />);
    const row = await rowFor('Stuti Yadav');
    expect(row.textContent).toMatch(/programme day/i);
    expect(row.textContent).not.toMatch(/next/i);
    expect(row.textContent).not.toMatch(/on the floor/i);
  });

  it('does not promote the second programme row either', async () => {
    render(<PtOsDashboard />);
    const row = await rowFor('Vipul Bhatia');
    expect(row.textContent).not.toMatch(/next/i);
    expect(row.textContent).not.toMatch(/on the floor/i);
  });

  it('offers Open, not Start, because nothing is booked', async () => {
    render(<PtOsDashboard />);
    expect((await rowFor('Stuti Yadav')).textContent).toMatch(/open/i);
    expect((await rowFor('Vipul Bhatia')).textContent).toMatch(/open/i);
    expect((await rowFor('Stuti Yadav')).textContent).not.toMatch(/start/i);
    await waitFor(() => expect(screen.queryByText(/resume/i)).toBeNull());
  });
});

describe('the sequence moves up as sessions finish', () => {
  it('drops a finished client and promotes the rest', async () => {
    roster = [
      client({ client_id: 'done', client_name: 'Finished Person', session_status: 'completed' }),
      client({ client_id: 'run', client_name: 'Stuti Yadav', session_status: 'in_progress' }),
      client({ client_id: 'next', client_name: 'Vipul Bhatia', start_time: '07:30', source: 'booked' }),
    ];
    render(<PtOsDashboard />);

    // The roster fetch resolves through the dashboard shell; under a parallel
    // test run the default 1 s findBy timeout is a load test, not a UI test.
    await screen.findAllByText('Stuti Yadav', {}, { timeout: 10000 });
    expect(screen.queryByText('Finished Person')).toBeNull();
    expect((await rowFor('Stuti Yadav')).textContent).toMatch(/on the floor/i);
    expect((await rowFor('Vipul Bhatia')).textContent).toMatch(/next/i);
  });
});

describe('when a submitted workout is waiting on review', () => {
  const review = {
    id: 'w1', client_id: 'done', client_name: 'Finished Person',
    session_date: '2026-08-22', submitted_at: null, program_name: null,
    workout_day: null, duration_minutes: null, exercise_count: 3, set_count: 9, volume: 1000,
  };

  it('does not call the day done while a review is waiting', async () => {
    // The member workout is `completed` for the roster, so the card used to
    // say "All done for today" while the trainer still had to review it.
    roster = [client({ client_id: 'done', client_name: 'Finished Person', session_status: 'completed' })];
    pending = [review];
    render(<PtOsDashboard />);

    await screen.findAllByText(/1 self-workout to review/i, {}, { timeout: 10000 });
    expect(screen.queryByText(/all done for today/i)).toBeNull();
  });

  it('still calls it done when nothing is waiting', async () => {
    roster = [client({ client_id: 'done', client_name: 'Finished Person', session_status: 'completed' })];
    pending = [];
    render(<PtOsDashboard />);

    await screen.findByText(/all done for today/i, {}, { timeout: 10000 });
  });

  it('does not call it all done when the review queue could not be read', async () => {
    // A failed read is not an empty queue. The card says what it knows —
    // the sessions are done — and names the check it could not make.
    roster = [client({ client_id: 'done', client_name: 'Finished Person', session_status: 'completed' })];
    pendingFails = true;
    render(<PtOsDashboard />);

    await screen.findByText(/sessions done for today/i, {}, { timeout: 10000 });
    expect(screen.queryByText(/all done for today/i)).toBeNull();
    expect(screen.getByText(/review queue did not come back/i)).toBeTruthy();
  });

  it('names a failed review read even when nothing is on today', async () => {
    // "Nothing on today" is true about the schedule, but it is not an
    // all-clear for the review queue. The failure has to survive the
    // compact-row rewrite.
    roster = [];
    pendingFails = true;
    render(<PtOsDashboard />);

    await screen.findByText(/nothing on today/i, {}, { timeout: 10000 });
    expect(screen.getByText(/review queue did not come back/i)).toBeTruthy();
  });
});

describe('the hero dock and the states around it', () => {
  it('names a failed roster read in the hero and in the card', async () => {
    rosterFails = true;
    render(<PtOsDashboard />);

    const hero = (await screen.findByRole('heading', { level: 1 }, { timeout: 10000 }))
      .closest('div.relative')!;
    await within(hero).findByText("Today's list didn't load.");
    const link = within(hero).getByRole('link', { name: /open today/i });
    expect(link.getAttribute('href')).toBe('/pt-os/today');

    // The card reads the same failed fetch; it must not call the day empty.
    await waitFor(() =>
      expect(screen.getAllByText("Today's list didn't load.")).toHaveLength(2));
  });

  it('says nothing is left when the roster is empty', async () => {
    render(<PtOsDashboard />);
    await screen.findByText('Nothing left today.', {}, { timeout: 10000 });
  });

  it('explains the missing target and offers no set link when can_set is false', async () => {
    target = { ...target, target_amount: null, balance: null, surplus: null, pct: null, can_set: false };
    render(<PtOsDashboard />);
    await screen.findByText(/An admin can set this month's target/i, {}, { timeout: 10000 });
    expect(document.querySelector('a[href="/insights/revenue"]')).toBeNull();
  });

  it('keeps the white card on fixed inks, not dark-mode text tokens', async () => {
    roster = [client({ client_name: 'Stuti Yadav' })];
    render(<PtOsDashboard />);

    // The chip and the pill live inside the opaque white Glass island; a
    // theme text token is cream in dark mode and vanishes on white.
    const chips = await screen.findAllByText(/programme day/i, {}, { timeout: 10000 });
    expect(chips.length).toBeGreaterThan(1);
    for (const chip of chips) expect(chip.style.color).not.toMatch(/var\(--text-/);

    const open = await screen.findByText('Open', {}, { timeout: 10000 });
    expect(open.style.color).not.toMatch(/var\(--text-/);
  });

  it('gives dashboard sections a real heading level', async () => {
    render(<PtOsDashboard />);
    const metrics = await screen.findByText('Key Metrics', {}, { timeout: 10000 });
    expect(metrics.tagName).toBe('H2');
    expect(screen.queryByText('Renewals')).toBeNull();
  });

  it('does not claim a next session on a completed day', async () => {
    roster = [client({ client_name: 'Finished Person', session_status: 'completed' })];
    render(<PtOsDashboard />);
    await screen.findByText(/all done for today/i, {}, { timeout: 10000 });
    expect(screen.queryByText('Any time')).toBeNull();
    expect(screen.queryByText('0 to go')).toBeNull();
  });
});
