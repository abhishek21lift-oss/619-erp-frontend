import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const state = vi.hoisted(() => ({
  bridge: true,
  get: vi.fn(),
  request: vi.fn(),
  settings: vi.fn(),
}));

vi.mock('@/lib/push', () => ({
  pushBridgeAvailable: () => state.bridge,
  getPushState: state.get,
  requestPushPermission: state.request,
  openPushSettings: state.settings,
}));

import PushEnableCard from '@/components/push/PushEnableCard';

beforeEach(() => {
  vi.clearAllMocks();
  state.bridge = true;
  state.get.mockResolvedValue({ supported: true, permission: 'prompt', token: null });
  state.request.mockResolvedValue({ supported: true, permission: 'denied', token: null });
});

describe('PushEnableCard', () => {
  it('stays hidden outside the Android shell', async () => {
    state.bridge = false;
    const { container } = render(<PushEnableCard app="member" />);
    await waitFor(() => expect(state.get).not.toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('stays hidden when Firebase is not configured on the build', async () => {
    state.get.mockResolvedValue({ supported: false, permission: 'prompt', token: null });
    const { container } = render(<PushEnableCard app="studio" />);
    await waitFor(() => expect(state.get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('stays hidden once notifications are allowed', async () => {
    state.get.mockResolvedValue({ supported: true, permission: 'granted', token: 'tok' });
    const { container } = render(<PushEnableCard app="studio" />);
    await waitFor(() => expect(state.get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('explains why before asking, and offers settings after a denial', async () => {
    render(<PushEnableCard app="member" />);

    expect(await screen.findByText('Get updates on this device')).toBeInTheDocument();
    expect(screen.getByText(/lock screen shows a short summary/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enable notifications' }));
    await waitFor(() => expect(state.request).toHaveBeenCalledTimes(1));

    const settings = await screen.findByRole('button', { name: 'Open settings' });
    fireEvent.click(settings);
    expect(state.settings).toHaveBeenCalledTimes(1);
  });
});
