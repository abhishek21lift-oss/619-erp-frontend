import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StorageLimitCell } from '@/components/platform/storage-centre';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { superAdmin: { updateOrg: vi.fn() } } }));

const row = (over: Record<string, unknown> = {}) => ({
  organization_id: 'org-1',
  organization_name: 'Studio One',
  plan_code: 'starter',
  bytes: 12 * 1024 * 1024,
  objects: 3,
  deleted_bytes: 0,
  categories: 2,
  last_upload_at: null,
  limit_mb: 50,
  limit_source: 'plan' as const,
  at_limit: false,
  ...over,
});

describe('StorageLimitCell', () => {
  beforeEach(() => vi.mocked(api.superAdmin.updateOrg).mockReset());

  it('shows usage against the allowance', () => {
    render(<StorageLimitCell row={row()} onSaved={() => {}} />);
    // Testing Library joins only direct text nodes, so the figure and the
    // allowance are asserted separately rather than as one string.
    expect(screen.getByText('12.0 MB')).toBeTruthy();
    expect(screen.getByText(/\/ 50\.0 MB/)).toBeTruthy();
  });

  it('shows Unlimited when no limit is set', () => {
    render(<StorageLimitCell row={row({ limit_mb: null, limit_source: 'unlimited' })} onSaved={() => {}} />);
    expect(screen.getByText(/unlimited/i)).toBeTruthy();
  });

  it('saves a blank input as null, not zero', async () => {
    vi.mocked(api.superAdmin.updateOrg).mockResolvedValue({ data: {} } as never);
    render(<StorageLimitCell row={row()} onSaved={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /edit storage limit/i }));
    fireEvent.change(screen.getByLabelText(/storage limit in megabytes/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(api.superAdmin.updateOrg)
      .toHaveBeenCalledWith('org-1', { storage_limit_mb: null }));
  });
});
