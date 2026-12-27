// The Registrations tab owns the operator's auto-approval switch. This pins
// the wiring: the current setting is read from Command Center settings, and a
// flip persists exactly that boolean before the control reflects it.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

const {
  registrations, commandCenterSettings, updateCommandCenterSettings,
  toastSuccess, toastError, toast,
} = vi.hoisted(() => {
  const toastSuccess = vi.fn();
  const toastError = vi.fn();
  return {
    registrations: vi.fn(),
    commandCenterSettings: vi.fn(),
    updateCommandCenterSettings: vi.fn(),
    toastSuccess,
    toastError,
    toast: { success: toastSuccess, error: toastError },
  };
});

vi.mock('@/lib/api', () => ({
  api: {
    superAdmin: { registrations, commandCenterSettings, updateCommandCenterSettings },
  },
}));

vi.mock('@/lib/toast', () => ({
  useToast: () => ({ toast }),
}));

const { default: RegistrationsTab } = await import(
  '@/app/(platform)/platform/_tabs/RegistrationsTab'
);

beforeEach(() => {
  vi.clearAllMocks();
  registrations.mockResolvedValue({ data: [], counts: {} });
  commandCenterSettings.mockResolvedValue({
    data: { auto_approve_registrations: false },
  });
  updateCommandCenterSettings.mockResolvedValue({
    data: { auto_approve_registrations: true },
  });
});

afterEach(() => { cleanup(); });

describe('registration auto-approval toggle', () => {
  it('turns auto-approval on and persists the boolean', async () => {
    render(<RegistrationsTab />);

    const toggle = await screen.findByRole('switch', {
      name: /auto-approve new studio registrations/i,
    });
    await waitFor(() => expect(toggle).not.toBeDisabled());
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(toggle);

    await waitFor(() => expect(updateCommandCenterSettings).toHaveBeenCalledWith({
      auto_approve_registrations: true,
    }));
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('Auto-approval is on'));
  });

  it('keeps the previous state and reports the error when saving fails', async () => {
    commandCenterSettings.mockResolvedValue({
      data: { auto_approve_registrations: true },
    });
    updateCommandCenterSettings.mockRejectedValue(new Error('Network down'));

    render(<RegistrationsTab />);

    const toggle = await screen.findByRole('switch', {
      name: /auto-approve new studio registrations/i,
    });
    await waitFor(() => expect(toggle).not.toBeDisabled());
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(toggle);

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Network down'));
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toastError).toHaveBeenCalledWith('Network down');
  });
});
