// Enrolling a client is a one-time event; correcting their enrolment afterwards
// is the normal case. This pins what separates the two:
//
//   * an edit must not reopen the signed agreement — the only way past that
//     gate is a fresh signature the client never gave, and re-signing would
//     overwrite the contract that was actually made;
//   * an edit must not change the client's status. The server promotes to
//     'active' whenever a term is in the body, so an edit that simply omitted
//     the field would activate a provisional (screening-pending) enrolment as
//     a side effect of fixing a typo.
//
// The enrolled page is otherwise the same form, which is why this is a mode
// rather than a second screen: dates, fee and payment already load and save
// there.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent, waitFor, within } from '@testing-library/react';
import { Suspense } from 'react';

const updateClient = vi.fn(() => Promise.resolve({ data: {} }));
let clientFixture: Record<string, unknown> = {};

vi.mock('@/lib/api', () => ({
  api: {
    pt: {
      client: () => Promise.resolve({ data: clientFixture }),
      updateClient: (id: string, body: Record<string, unknown>) => updateClient(id, body),
    },
    clients: { renewalHistory: () => Promise.resolve({ data: [] }) },
    progress: { goals: { list: () => Promise.resolve({ data: [] }) } },
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/toast', () => ({
  useToast: () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }),
}));
vi.mock('@/components/Guard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/pt-os/client/JourneyNextButton', () => ({ default: () => null }));
vi.mock('@/components/pt-os/shared/SignaturePad', () => ({
  SignaturePad: ({ label }: { label: string }) => <div>{label}</div>,
}));

import Page from '@/app/(chrome)/pt-os/clients/[id]/enroll/page';

/** Everything the form needs to be valid without anyone typing. */
const LOADED = {
  id: 'c1', name: 'Hari Narayan Singh', trainer_name: 'Ajeet',
  training_mode: 'Offline', preferred_workout_time: '07:00',
  preferred_training_days: 'Mon, Wed', sessions_per_week: 3,
  workout_experience_level: 'beginner', previous_trainer_experience: false,
  duration_months: 3, final_amount: '30000', paid_amount: '5000',
  payment_method: 'UPI',
};

const enrolled = { ...LOADED, status: 'pending', has_pt_term: true, pt_start_date: '2026-10-01', pt_end_date: '2099-12-31' };
const notEnrolled = { ...LOADED, status: 'pending', has_pt_term: false, pt_start_date: null, pt_end_date: null };

// The page reads its route params with React's `use`, so it suspends on the
// first render; Next supplies the boundary in production, the test has to.
const renderPage = async () => {
  await act(async () => {
    render(
      <Suspense fallback={null}>
        <Page params={Promise.resolve({ id: 'c1' })} />
      </Suspense>,
    );
  });
};

beforeEach(() => {
  updateClient.mockClear();
});

describe('editing an enrolment that already exists', () => {
  it('saves without asking for a signature the client never gave', async () => {
    clientFixture = enrolled;
    await renderPage();

    const save = await screen.findByRole('button', { name: /save changes/i });
    expect(screen.queryByRole('dialog', { name: /digital agreement/i })).toBeNull();

    fireEvent.click(save);

    await waitFor(() => expect(updateClient).toHaveBeenCalledTimes(1));
    // The gate never opened — the click went straight to the server.
    expect(screen.queryByRole('dialog', { name: /digital agreement/i })).toBeNull();
    expect(updateClient.mock.calls[0][1].agreement_signature).toBeUndefined();
  });

  it('leaves the status exactly as it was', async () => {
    // 'pending' is a provisional enrolment: the term is written, activation
    // waits on screening. An edit must not be what activates them.
    clientFixture = enrolled;
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(updateClient).toHaveBeenCalledTimes(1));
    expect(updateClient.mock.calls[0][1].status).toBe('pending');
  });

  it('still calls the first save an enrolment, and keeps the agreement gate', async () => {
    clientFixture = notEnrolled;
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /finish/i }));

    // Nothing is written until the agreement is signed.
    expect(screen.getByRole('dialog', { name: /digital agreement/i })).toBeTruthy();
    expect(updateClient).not.toHaveBeenCalled();
  });

  it('treats a package price with no end date as not enrolled yet', async () => {
    // A package sets final_amount at creation, which is enough for
    // hasPtTerm() to call the client enrolled. No term exists until an END
    // DATE is written, and that first save is still an agreement.
    clientFixture = { ...LOADED, status: 'pending', has_pt_term: true, pt_start_date: null, pt_end_date: null };
    await renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /finish/i }));

    expect(screen.getByRole('dialog', { name: /digital agreement/i })).toBeTruthy();
    expect(updateClient).not.toHaveBeenCalled();
  });

  it('loads and saves session length and equipment with the rest of training availability', async () => {
    clientFixture = { ...enrolled, session_minutes: 75, equipment: 'dumbbells' };
    await renderPage();

    expect(screen.getByText('Training Availability')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Session Length: 75 minutes' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Equipment: Dumbbells Only' })).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(updateClient).toHaveBeenCalledTimes(1));
    const payload = updateClient.mock.calls[0][1];
    expect(payload.session_minutes).toBe(75);
    expect(payload.equipment).toBe('dumbbells');
  });

  it('shows the enrolment on file and its signed PDF before editing', async () => {
    // Revisiting this page used to give a trainer the prefilled form and
    // nothing else: no statement of the term already on file, and no way to
    // get the signed enrolment form back. The success screen had the download.
    clientFixture = enrolled;
    await renderPage();

    expect(await screen.findByText(/Existing enrolment/i)).toBeTruthy();
    const panel = screen.getByText(/Existing enrolment/i).closest('section');
    expect(panel).not.toBeNull();
    expect(within(panel!).getByText(/October 2026/)).toBeTruthy();
    expect(within(panel!).getByText(/December 2099/)).toBeTruthy();
    expect(within(panel!).getByText(/₹30,000/)).toBeTruthy();
    expect(within(panel!).getByText(/₹25,000/)).toBeTruthy();
    expect(within(panel!).getByRole('button', { name: /Download enrolment form \(PDF\)/i })).toBeTruthy();
  });

  it('keeps the existing-enrolment card on the term on file when the duration is edited', async () => {
    clientFixture = enrolled;
    await renderPage();

    const panel = (await screen.findByText(/Existing enrolment/i)).closest('section')!;
    expect(within(panel).getByText(/· 3 months/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'PT Duration: 3 Months' }));
    fireEvent.click(await screen.findByRole('button', { name: '6 Months' }));

    expect(within(panel).getByText(/· 3 months/)).toBeTruthy();
    expect(within(panel).queryByText(/· 6 months/)).toBeNull();
  });

  it('shows the calendar term weeks separately from the 4-week-month session estimate', async () => {
    clientFixture = {
      ...enrolled,
      pt_start_date: '2026-10-19', pt_end_date: '2027-01-19',
      duration_months: 3, sessions_per_week: 6,
    };
    await renderPage();

    await screen.findByText(/Existing enrolment/i);
    expect(within(screen.getByText('Total Weeks').parentElement!).getByText('13')).toBeTruthy();
    expect(within(screen.getByText('Estimated Sessions').parentElement!).getByText('72')).toBeTruthy();
    expect(screen.getByText(/4-week month/)).toBeTruthy();
  });

  it('does not show that card before the first enrolment', async () => {
    clientFixture = notEnrolled;
    await renderPage();

    expect(screen.getByRole('button', { name: /finish/i })).toBeTruthy();
    expect(screen.queryByText(/Existing enrolment/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Download enrolment form \(PDF\)/i })).toBeNull();
  });
});
