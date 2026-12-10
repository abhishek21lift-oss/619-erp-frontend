// The operator team surface in Users.
//
// The server owns every rule (grant only an org-less super_admin, no
// self-revocation, sessions die with the grant). This pins what the console
// offers and what it sends, because a destructive button on the wrong row is
// the client-side failure that matters here.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

const listUsers = vi.fn();
const userSummary = vi.fn();
const createOperator = vi.fn();
const grantAccess = vi.fn();
const revokeAccess = vi.fn();
const forceLogout = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    superAdmin: {
      listUsers: (...a: unknown[]) => listUsers(...a),
      userSummary: (...a: unknown[]) => userSummary(...a),
      createOperator: (...a: unknown[]) => createOperator(...a),
      grantPlatformAccess: (...a: unknown[]) => grantAccess(...a),
      revokePlatformAccess: (...a: unknown[]) => revokeAccess(...a),
      forceLogout: (...a: unknown[]) => forceLogout(...a),
    },
  },
}));

import UsersTab from '@/app/(platform)/platform/_tabs/UsersTab';

const operator = (over: Record<string, unknown> = {}) => ({
  id: 'op-2',
  name: 'Ops Two',
  email: 'two@example.com',
  role: 'super_admin',
  trainer_id: null,
  is_active: true,
  deleted_at: null,
  organization_id: null,
  organization_name: null,
  organization_status: null,
  has_platform_grant: true,
  mfa_enabled: true,
  active_sessions: 2,
  last_login: null,
  ...over,
});

const SUMMARY = {
  total: 1, active: 1, inactive: 0, deleted: 0,
  owners: 0, members: 0, platform: 1, never_signed_in: 0, dormant_90d: 0,
};

beforeEach(() => {
  listUsers.mockReset();
  userSummary.mockReset();
  createOperator.mockReset();
  grantAccess.mockReset();
  revokeAccess.mockReset();
  forceLogout.mockReset();

  listUsers.mockResolvedValue({ data: [operator()], total: 1 });
  userSummary.mockResolvedValue({ data: SUMMARY });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => cleanup());

describe('Users — operator team', () => {
  it('offers sign-out and revoke on a live operator', async () => {
    revokeAccess.mockResolvedValue({ data: { message: 'Platform access revoked and all sessions ended' } });

    render(<UsersTab />);

    expect(await screen.findByText('Ops Two')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^revoke$/i }));

    await waitFor(() => expect(revokeAccess).toHaveBeenCalledWith('op-2'));
    expect(await screen.findByRole('status')).toHaveTextContent(/access revoked/i);
  });

  it('offers restore, not revoke, when the grant is gone', async () => {
    listUsers.mockResolvedValue({
      data: [operator({ has_platform_grant: false, active_sessions: 0 })],
      total: 1,
    });
    grantAccess.mockResolvedValue({ data: { message: 'Platform access granted' } });

    render(<UsersTab />);

    expect(await screen.findByRole('button', { name: /restore access/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^revoke$/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /restore access/i }));
    await waitFor(() => expect(grantAccess).toHaveBeenCalledWith('op-2'));
  });

  it('creates a separate account and emails the setup link', async () => {
    createOperator.mockResolvedValue({
      data: { message: 'Operator created. A password setup link was emailed to three@example.com.' },
    });

    render(<UsersTab />);
    await screen.findByText('Ops Two');

    fireEvent.click(screen.getByRole('button', { name: /add operator/i }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ops Three' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'three@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /create & email link/i }));

    await waitFor(() => expect(createOperator).toHaveBeenCalledWith({
      name: 'Ops Three',
      email: 'three@example.com',
    }));
    expect(await screen.findByRole('status')).toHaveTextContent(/emailed/i);
  });
});
