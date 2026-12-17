// The trainer's client profile, rendered end to end against a stubbed API:
// the hero, the action row (Renew for a client with a term, never both Renew
// and Enroll), the membership card with its overdue state announced, the
// notes and the running programme. Child cards that fetch their own data are
// stubbed — they have tests of their own.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, act, fireEvent, within } from '@testing-library/react';
import { Suspense } from 'react';

const client = {
  id: 'c1', unique_id: 'PT-001', name: 'Hari Narayan Singh', email: 'hari@example.com', mobile: '9876543210',
  gender: 'male', dob: '1990-01-01', trainer_name: 'Ajeet', base_amount: 30000, discount: 0, final_amount: 30000,
  paid_amount: 20000, balance_amount: 10000, current_term_fee: 30000, current_term_paid: 20000, current_term_balance: 10000,
  pt_start_date: '2026-08-01', pt_end_date: '2026-11-01', duration_months: 3, monthly_pt_amount: 10000,
  trainer_commission: 0, status: 'active', days_left: 5, due_status: 'OVERDUE', notes: 'Left knee — no deep lunges.',
  screening: {
    consent: { status: 'completed' },
    parq: { status: 'submitted', risk_level: 'low', has_valid_clearance: false, complete: true, stale: false },
    block: null, warnings: [], missing: [], complete: true,
  },
};
const deep = (): any => new Proxy(function () {}, {
  get: (_t, k) => (k === 'then' ? undefined : deep()),
  apply: () => Promise.resolve({ data: [] }),
});
/** Newest first, the order the API returns. */
let weightSeries: Array<{ on: string; kg: number; source: string }> = [];

/** The dashboard read. Sections this file does not assert stay empty. */
function client360() {
  return {
    generated_at: '2026-11-13T06:00:00.000Z',
    client: {
      id: 'c1', name: client.name, unique_id: 'PT-001', gender: 'male', age: 34,
      mobile: client.mobile, email: client.email, trainer_name: 'Ajeet',
      goal: null, injuries: null, notes: client.notes, status: 'active',
      joined_on: '2026-08-01', term_end: '2026-11-01', days_left: 5,
    },
    membership: {
      active: true, plan_name: null, start_date: '2026-08-01', end_date: '2026-11-01',
      days_left: 5, due_status: 'OVERDUE', current_term_fee: 30000,
      current_term_paid: 20000, current_term_balance: 10000,
    },
    kpis: {
      weight_kg: null, weight_change_kg: null, weight_change_since: null, body_fat_pct: null,
      bmi: null, sessions_remaining: null, attendance_30d: 0, workout_adherence_pct: null,
      nutrition_adherence_pct: null, outstanding_balance: 10000,
    },
    assessment: {
      present: false, as_of: null, readiness: { present: false }, body: { present: false },
      capacity: { present: false }, overall_max: null, limitations: { present: false },
    },
    training: {
      present: false, plan_name: null, started_on: null, progress_pct: null,
      sessions_28d: 0, completed_28d: 0, adherence_pct: null, last_session: null,
    },
    nutrition: {
      present: false, plan_name: null, start_date: null, targets: null,
      logged_days_7d: 0, avg_calories_7d: null, adherence_pct: null,
    },
    attendance: { last_30d: 0, last_90d: 0, recent: [], packages: [], sessions_remaining: null },
    progress: {
      weight_series: weightSeries,
      measurements: { weight_kg: null, body_fat_pct: null, lean_mass_kg: null, waist_cm: null, as_of: null },
    },
    goals: { primary: { present: false }, detail: { present: false } },
    notes: { client: client.notes },
    finance: { recent_payments: [], outstanding: 10000, due_status: 'OVERDUE' },
    timeline: [], insights: [], alerts: [], recovery: { present: false, weeks: [] },
    completeness: { pct: 0, missing: [], stale: [] },
  };
}

vi.mock('@/lib/api', () => ({
  api: new Proxy({}, {
    get: (_t, k) => {
      if (k === 'progress') return {
        goals: { list: () => Promise.resolve({ data: [] }) },
      };
      if (k === 'pt') return { client: () => Promise.resolve({ data: client }), client360: () => Promise.resolve({ data: client360() }), subscriptions: () => Promise.resolve({ data: [] }), memberGoals: () => Promise.resolve({ data: { studio: null, goals: [] } }), journey: () => Promise.resolve({ data: { steps: [{ key: 'welcome_tour', state: 'done' }, { key: 'consent', state: 'todo' }], next: 'consent', screening: null } }) };
      if (k === 'workouts') return { assignments: { list: () => Promise.resolve([{ plan_name: 'Hypertrophy A' }]) } };
      return deep();
    },
  }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/auth-context', () => ({ useAuth: () => ({ user: { organization_name: 'Studio' } }) }));
vi.mock('@/lib/toast', () => ({ useToast: () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }) }));
vi.mock('@/components/Guard', () => ({ default: ({ children }: any) => <>{children}</> }));
vi.mock('@/components/pt-os/ClientSnapshot', () => ({
  default: () => null,
  normaliseSnapshot: (data: unknown) => data,
}));
vi.mock('@/components/pt-os/ClientLoginCard', () => ({ default: () => null }));
vi.mock('@/components/pt-os/ClientAiGenerateCard', () => ({ default: () => <div>AI generate card</div> }));

import Page from '@/app/(chrome)/pt-os/clients/[id]/page';

// framer-motion and the chart's responsive hook read this during render.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

describe('client profile', () => {
  // The render itself is ~3s warm (a cold import can double that), so the 5s
  // default fails under a loaded machine — it timed out at 5.08s on this file
  // alone. The assertions are unchanged; only the clock is less tight.
  it('renders the hero, actions, membership, notes and programme', { timeout: 15000 }, async () => {
    const params = Promise.resolve({ id: 'c1' });
    await act(async () => { render(<Suspense fallback="loading"><Page params={params} /></Suspense>); await params; });
    await waitFor(() => expect(screen.getAllByText('Hari Narayan Singh').length).toBeGreaterThan(0), { timeout: 3000 });
    expect(screen.getByRole('link', { name: 'Renew' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Enroll' })).toBeNull();
    // An enrolled client can correct their term without re-enrolling them,
    // which would rewrite the payment history (the server refuses it).
    expect(screen.getByRole('link', { name: /edit enrolment/i }))
      .toHaveAttribute('href', '/pt-os/clients/c1/enroll');
    expect(screen.getByRole('link', { name: 'Call' })).toBeTruthy();
    // The e2e renewal-offer journey opens the sheet by this accessible name.
    expect(screen.getByRole('button', { name: 'Renewal offer' })).toBeTruthy();
    expect(screen.getByText('5 days left')).toBeTruthy();
    expect(screen.getByText('PT membership')).toBeTruthy();
    expect(screen.getByText('— Overdue')).toBeTruthy();
    expect(screen.getByText(/Safety clearance · Cleared to train/)).toBeTruthy();
    // Term dates live on the membership card only; the assignment card keeps
    // the facts that are not already on it.
    const assignment = screen.getByText('PT assignment').closest('section');
    expect(assignment).toBeTruthy();
    expect(within(assignment!).queryByText('Start')).toBeNull();
    expect(within(assignment!).queryByText('End')).toBeNull();
    expect(within(assignment!).getByText('Duration')).toBeTruthy();
    expect(within(assignment!).getByText('Monthly fee')).toBeTruthy();
    expect(screen.getByText('Left knee — no deep lunges.')).toBeTruthy();
    // The hero no longer carries these three stat tiles.
    const hero = screen.getByRole('heading', { name: 'Hari Narayan Singh' }).closest('section');
    expect(hero).toBeTruthy();
    expect(within(hero!).queryByText('Days left')).toBeNull();
    expect(within(hero!).queryByText('Trainer')).toBeNull();
    expect(within(hero!).queryByText('Programme')).toBeNull();
    // The programme itself still renders in its own tab.
    fireEvent.click(screen.getByRole('link', { name: 'Training' }));
    await waitFor(() => expect(screen.getByText(/Hypertrophy A/)).toBeTruthy());
  });

  it('draws the weight trend oldest to newest even though the API answers newest first', { timeout: 15000 }, async () => {
    weightSeries = [
      { on: '2026-05-01', kg: 70, source: 'assessment' },
      { on: '2026-04-01', kg: 75, source: 'assessment' },
      { on: '2026-03-01', kg: 80, source: 'assessment' },
    ];
    try {
      window.history.replaceState({}, '', '/pt-os/clients/c1');
      const params = Promise.resolve({ id: 'c1' });
      await act(async () => { render(<Suspense fallback="loading"><Page params={params} /></Suspense>); await params; });
      await waitFor(() => expect(screen.getByText(/Weight trend:/)).toBeTruthy());
      // The first point is the oldest, so the summary and the line agree.
      expect(screen.getByText(/Weight trend:/)).toHaveTextContent('80 kg on 01 Mar 2026 to 70 kg on 01 May 2026.');
    } finally {
      weightSeries = [];
    }
  });

  it('does not print ₹0 a month for a term paid upfront', { timeout: 15000 }, async () => {
    // A client on a ₹30,000 term with no monthly split is not "₹0/month" —
    // that reads as unpaid, not paid in full.
    window.history.replaceState({}, '', '/pt-os/clients/c1');
    const previous = client.monthly_pt_amount;
    client.monthly_pt_amount = 0;
    try {
      const params = Promise.resolve({ id: 'c1' });
      await act(async () => { render(<Suspense fallback="loading"><Page params={params} /></Suspense>); await params; });
      await waitFor(() => expect(screen.getAllByText('Hari Narayan Singh').length).toBeGreaterThan(0), { timeout: 3000 });
      const assignment = screen.getByText('PT assignment').closest('section');
      expect(within(assignment!).getByText('Paid upfront')).toBeTruthy();
      expect(within(assignment!).queryByText('₹0')).toBeNull();
      expect(within(assignment!).getByText('Monthly fee')).toBeTruthy();
    } finally {
      client.monthly_pt_amount = previous;
    }
  });
});
