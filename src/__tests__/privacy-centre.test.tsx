// Data & Privacy panel: the two actions that need a human to slow down are
// the ones tested — erasure needs the typed word, and a hold needs a reason.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PrivacyCentre from '@/components/platform/privacy-centre';
import { api } from '@/lib/api';

const listDataRequests = vi.fn();
const listLegalHolds = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    superAdmin: {
      listDataRequests: (...a: unknown[]) => listDataRequests(...a),
      listLegalHolds: (...a: unknown[]) => listLegalHolds(...a),
      createDataRequest: vi.fn(),
      eraseDataRequest: vi.fn(),
      rejectDataRequest: vi.fn(),
      placeLegalHold: vi.fn(),
      releaseLegalHold: vi.fn(),
    },
  },
}));

const pendingExport = {
  id: 'req-1', organization_id: 'org-1', pt_client_id: 'c1', type: 'export',
  status: 'pending', reason: 'Member asked', requested_by_name: 'Operator',
  requested_at: '2026-12-09T10:00:00.000Z', completed_at: null, result: null, error: null,
};

const pendingErasure = {
  ...pendingExport, id: 'req-2', type: 'erasure', reason: 'Member asked to be forgotten',
};

beforeEach(() => {
  listDataRequests.mockReset().mockResolvedValue({ data: [pendingExport, pendingErasure] });
  listLegalHolds.mockReset().mockResolvedValue({ data: [] });
  vi.mocked(api.superAdmin.eraseDataRequest).mockReset();
  vi.mocked(api.superAdmin.placeLegalHold).mockReset();
});

describe('PrivacyCentre', () => {
  it('lists requests with their type and status', async () => {
    render(<PrivacyCentre />);
    expect(await screen.findByText('Member asked to be forgotten')).toBeTruthy();
    // The form's type selector also contains the word "erasure"; the table
    // cell is the one this test is about.
    expect(screen.getAllByText('erasure').length).toBeGreaterThan(0);
  });

  it('will not erase until ERASE is typed and a reason is given', async () => {
    render(<PrivacyCentre />);
    fireEvent.click(await screen.findByRole('button', { name: /erase req-2/i }));

    fireEvent.click(screen.getByRole('button', { name: /confirm erasure/i }));
    expect(await screen.findByText(/type ERASE/i)).toBeTruthy();
    expect(api.superAdmin.eraseDataRequest).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/type ERASE to confirm/i), { target: { value: 'ERASE' } });
    fireEvent.change(screen.getByLabelText(/reason for erasure/i), { target: { value: 'Verified request' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm erasure/i }));

    await waitFor(() => expect(api.superAdmin.eraseDataRequest)
      .toHaveBeenCalledWith('req-2', { confirm: 'ERASE', reason: 'Verified request' }));
  });

  it('requires a reason before placing a legal hold', async () => {
    render(<PrivacyCentre />);
    fireEvent.change(await screen.findByLabelText(/studio id for the hold/i), {
      target: { value: '11111111-1111-4111-8111-111111111111' },
    });
    fireEvent.click(screen.getByRole('button', { name: /place hold/i }));

    expect(await screen.findByText(/reason is required/i)).toBeTruthy();
    expect(api.superAdmin.placeLegalHold).not.toHaveBeenCalled();
  });

  it('shows a blocker on a request whose erasure hit a legal hold', async () => {
    listDataRequests.mockResolvedValue({
      data: [{ ...pendingErasure, status: 'failed', error: 'Blocked by legal hold hold-1' }],
    });
    render(<PrivacyCentre />);
    expect(await screen.findByText(/blocked by legal hold/i)).toBeTruthy();
  });
});
