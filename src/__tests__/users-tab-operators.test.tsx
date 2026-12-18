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

const authState = vi.hoisted(() => ({ selfId: 'op-1' as string | null }));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: authState.selfId ? { id: authState.selfId } : null }),
}));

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
import {
  CommandCenterRefreshProvider, useCommandCenterRefreshRegistry,
} from '@/contexts/command-center-refresh';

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

function RefreshHarness() {
  const { refreshAll } = useCommandCenterRefreshRegistry();
  return (
    <>
      <button onClick={() => { void refreshAll(); }}>shell-refresh</button>
      <UsersTab />
    </>
  );
}

beforeEach(() => {
  authState.selfId = 'op-1';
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

// Both the phone card list and the md+ table render in jsdom (CSS decides
// which is visible), so every row action appears twice in the DOM.
describe('Users — operator team', () => {
  it('offers sign-out and revoke on a live operator', async () => {
    revokeAccess.mockResolvedValue({ data: { message: 'Platform access revoked and all sessions ended' } });

    render(<UsersTab />);

    expect((await screen.findAllByText('Ops Two')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /^revoke$/i })[0]);

    await waitFor(() => expect(revokeAccess).toHaveBeenCalledWith('op-2'));
    expect(await screen.findByRole('status')).toHaveTextContent(/access revoked/i);
  });

  it('hides revoke on the signed-in operator own row but keeps sign out', async () => {
    authState.selfId = 'op-2';
    render(<UsersTab />);

    expect((await screen.findAllByText('Ops Two')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^revoke$/i })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^sign out$/i }).length).toBeGreaterThan(0);
  });

  it('shows MFA state only on operators and shows session units', async () => {
    listUsers.mockResolvedValue({
      data: [
        operator(),
        operator({ id: 'tr-1', name: 'Trainer One', email: 't@example.com', role: 'trainer', mfa_enabled: false, active_sessions: 1, organization_name: 'Studio' }),
      ],
      total: 2,
    });

    render(<UsersTab />);
    expect((await screen.findAllByText('Trainer One')).length).toBeGreaterThan(0);
    expect(screen.queryByText('No MFA')).toBeNull();
    expect(screen.getAllByText('2 live sessions').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1 live session').length).toBeGreaterThan(0);
  });

  it('offers restore, not revoke, when the grant is gone', async () => {
    listUsers.mockResolvedValue({
      data: [operator({ has_platform_grant: false, active_sessions: 0 })],
      total: 1,
    });
    grantAccess.mockResolvedValue({ data: { message: 'Platform access granted' } });

    render(<UsersTab />);

    const restore = await screen.findAllByRole('button', { name: /restore access/i });
    expect(restore.length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^revoke$/i })).toBeNull();

    fireEvent.click(restore[0]);
    await waitFor(() => expect(grantAccess).toHaveBeenCalledWith('op-2'));
  });

  it('creates a separate account and emails the setup link', async () => {
    createOperator.mockResolvedValue({
      data: { message: 'Operator created. A password setup link was emailed to three@example.com.' },
    });

    render(<UsersTab />);
    expect((await screen.findAllByText('Ops Two')).length).toBeGreaterThan(0);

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

  it('refreshes the summary with the list and surfaces a failed refresh', async () => {
    render(<CommandCenterRefreshProvider><RefreshHarness /></CommandCenterRefreshProvider>);
    expect((await screen.findAllByText('Ops Two')).length).toBeGreaterThan(0);
    await waitFor(() => expect(userSummary).toHaveBeenCalledTimes(1));

    listUsers.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'shell-refresh' }));

    await waitFor(() => expect(userSummary).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i);
  });
});
