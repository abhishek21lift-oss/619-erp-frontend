// Dual control in the Command Center panel.
//
// The server enforces the gate; this pins what the operator sees and what the
// client sends: a pending queue another operator can decide, an own request
// that cannot be approved, and an execution that carries the approval id once
// it has been granted.
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const commands = vi.fn();
const approvals = vi.fn();
const approve = vi.fn();
const deny = vi.fn();
const run = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    superAdmin: {
      commandCenterCommands: (...a: unknown[]) => commands(...a),
      commandCenterApprovals: (...a: unknown[]) => approvals(...a),
      approveCommandCenterApproval: (...a: unknown[]) => approve(...a),
      denyCommandCenterApproval: (...a: unknown[]) => deny(...a),
      runCommandCenterCommand: (...a: unknown[]) => run(...a),
    },
  },
}));

import CommandPanel from '@/components/platform/command-panel';
import { ApiError } from '@/lib/http';

const REQUIRED = { required: true, operators: 2, ttl_ms: 900_000 };
const SOLO = { required: false, operators: 1, ttl_ms: 900_000 };

const destructive = {
  name: 'queue.clearFailed', label: 'Clear failed jobs', description: 'Removes failed jobs',
  blast_radius: 'IRREVERSIBLE. The failed jobs and their payloads are gone.',
  destructive: true, accepts_queue: true, queues: ['email'],
  unavailable_reason: null, cooldown_ms: 30_000,
};

const row = (over: Record<string, unknown> = {}) => ({
  id: 'a1', command: 'queue.clearFailed', queue: 'email',
  requested_by: 'u1', requested_by_name: 'Ops One',
  requested_at: new Date().toISOString(), status: 'pending',
  decided_by: null, decided_by_name: null, decided_at: null,
  decision_note: null, expires_at: new Date(Date.now() + 60_000).toISOString(),
  consumed_at: null, result: null,
  ...over,
});

const queue = (pending: unknown[], mine: unknown[], mode = REQUIRED) => ({
  data: { pending, mine, mode },
});

async function typeAndRun(name = 'queue.clearFailed') {
  fireEvent.click(await screen.findByRole('button', { name: /^\s*run\s*$/i }));
  const input = await screen.findByLabelText(/to confirm/i);
  fireEvent.change(input, { target: { value: name } });
  const dialog = await screen.findByRole('dialog');
  const buttons = Array.from(dialog.querySelectorAll('button'));
  fireEvent.click(buttons[buttons.length - 1]);
}

beforeEach(() => {
  commands.mockReset();
  approvals.mockReset();
  approve.mockReset();
  deny.mockReset();
  run.mockReset();
  commands.mockResolvedValue({ data: { commands: [destructive], approvals: REQUIRED } });
  approvals.mockResolvedValue(queue([], [], REQUIRED));
  approve.mockResolvedValue({ data: row({ status: 'approved' }) });
  deny.mockResolvedValue({ data: row({ status: 'denied' }) });
});

describe('the approval queue', () => {
  it('lets another operator approve a destructive command request', async () => {
    const other = row({ requested_by: 'u2', requested_by_name: 'Ops Two' });
    approvals.mockResolvedValue(queue([other], [], REQUIRED));

    render(<CommandPanel />);

    expect(await screen.findByText(/Requested by Ops Two/)).toBeTruthy();
    expect(screen.getByText(/Clear failed jobs · email/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^approve$/i }));
    await waitFor(() => expect(approve).toHaveBeenCalledWith('a1'));
  });

  it('shows an own request as waiting and does not offer self-approval', async () => {
    const own = row();
    approvals.mockResolvedValue(queue([own], [own], REQUIRED));

    render(<CommandPanel />);

    expect(await screen.findByText(/Requested by you/)).toBeTruthy();
    expect(screen.getAllByText(/Waiting for another operator/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^approve$/i })).toBeNull();
  });
});

describe('a destructive press', () => {
  it('creates a request and shows the waiting state instead of running', async () => {
    run.mockRejectedValueOnce(new ApiError('confirm', 428, 'CONFIRMATION_REQUIRED'));
    const pending = row();
    run.mockResolvedValueOnce({ data: { approval_required: true, approval: pending } });
    // First load (on mount): empty. After the 202, the queue reports the row.
    approvals
      .mockResolvedValueOnce(queue([], [], REQUIRED))
      .mockResolvedValueOnce(queue([pending], [pending], REQUIRED));

    render(<CommandPanel />);
    await typeAndRun();

    expect(await screen.findByText(/Waiting for another operator to approve/)).toBeTruthy();
    expect(run).toHaveBeenCalledTimes(2);
    const [, body] = run.mock.calls[1];
    expect(body).toMatchObject({ queue: 'email', confirm: 'queue.clearFailed' });
    expect(body).not.toHaveProperty('approval_id');
  });

  it('re-runs an approved request with its approval id after the typed confirmation', async () => {
    const approved = row({
      status: 'approved', decided_by: 'u2', decided_by_name: 'Ops Two',
      decided_at: new Date().toISOString(),
    });
    approvals.mockResolvedValue(queue([], [approved], REQUIRED));
    run.mockResolvedValueOnce({
      data: { command: 'queue.clearFailed', queue: 'email', outcome: 'ok', duration_ms: 12, output: { removed_approx: 3 } },
    });

    render(<CommandPanel />);
    expect(await screen.findByText(/Approved by Ops Two/)).toBeTruthy();
    await typeAndRun();

    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    const [, body] = run.mock.calls[0];
    expect(body).toMatchObject({
      queue: 'email', confirm: 'queue.clearFailed', approval_id: 'a1',
    });
  });
});

describe('solo mode', () => {
  it('warns that the action is not dual-controlled and does not poll approvals', async () => {
    commands.mockResolvedValue({ data: { commands: [destructive], approvals: SOLO } });

    render(<CommandPanel />);

    expect(await screen.findByText(/Only one platform operator/)).toBeTruthy();
    expect(approvals).not.toHaveBeenCalled();
  });
});
