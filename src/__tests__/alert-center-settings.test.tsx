// The Delivery panel's two contact lists feed the backend alert channels.
// This pins the wiring: what the operator types is split into E.164 entries and
// sent as arrays, beside the existing webhook and thresholds.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AlertCenter from '@/components/platform/alert-center';

const alerts = vi.fn();
const getSettings = vi.fn();
const updateSettings = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    superAdmin: {
      commandCenterAlerts: () => alerts(),
      commandCenterSettings: () => getSettings(),
      updateCommandCenterSettings: (body: unknown) => updateSettings(body),
      acknowledgeAlert: vi.fn(),
      resolveAlert: vi.fn(),
    },
  },
}));

const settings = {
  alert_webhook_url: null,
  alert_sms_numbers: ['+919876543210'],
  alert_whatsapp_numbers: [],
  host_thresholds: {
    cpu: { warning: 0.9 },
    memory: { warning: 0.85, critical: 0.95 },
    disk: { warning: 0.85, critical: 0.95 },
    load: { warning: 2 },
  },
  updated_at: null,
};

beforeEach(() => {
  alerts.mockReset().mockResolvedValue({ data: { alerts: [], stats: {} } });
  getSettings.mockReset().mockResolvedValue({ data: settings });
  updateSettings.mockReset().mockResolvedValue({ data: settings });
});

describe('alert delivery settings', () => {
  it('sends both contact lists as arrays, split from one input each', async () => {
    render(<AlertCenter />);

    fireEvent.click(await screen.findByRole('button', { name: /Delivery/i }));

    const sms = await screen.findByLabelText('SMS alert numbers');
    const whatsapp = screen.getByLabelText('WhatsApp alert numbers');
    expect(sms).toHaveValue('+919876543210');

    fireEvent.change(sms, { target: { value: '+919876543211, +919876543212' } });
    fireEvent.change(whatsapp, { target: { value: '+919876543213' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    expect(updateSettings).toHaveBeenCalledWith(expect.objectContaining({
      alert_sms_numbers: ['+919876543211', '+919876543212'],
      alert_whatsapp_numbers: ['+919876543213'],
    }));
  });
});
