// Start Free must tell the truth about what happened to the application:
// with auto-approval on, the studio is already live and the sign-in link
// works; with it off, the application is still waiting for a human.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

const { registerStudio } = vi.hoisted(() => ({ registerStudio: vi.fn() }));

vi.mock('@/lib/api', () => ({ api: { auth: { registerStudio } } }));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: null, loading: false }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/start-free',
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/components/PublicPullToRefresh', () => ({ default: () => null }));

const { default: StartFreePage } = await import('@/app/(bare)/start-free/page');

function submitForm() {
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Asha Rao' } });
  fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Asha Strength' } });
  fireEvent.change(screen.getByLabelText('Mobile number'), { target: { value: '9876543210' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'asha@example.com' } });
  fireEvent.change(screen.getByLabelText('Create password'), { target: { value: 'Str0ng!pass' } });
  fireEvent.click(screen.getByRole('button', { name: /create account/i }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({ data: { trial_days: 3 } }),
  })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Start Free completion state', () => {
  it('shows the live studio and a sign-in link when auto-approved', async () => {
    registerStudio.mockResolvedValue({ data: { status: 'approved', organization_id: 'org-1' } });
    render(<StartFreePage />);

    submitForm();

    await waitFor(() => expect(registerStudio).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading', { name: /your studio is live/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in to your studio/i }))
      .toHaveAttribute('href', '/login');
    expect(screen.queryByText(/pending approval/i)).toBeNull();
  });

  it('shows the pending-approval state when the studio is still queued', async () => {
    registerStudio.mockResolvedValue({ data: { status: 'pending' } });
    render(<StartFreePage />);

    submitForm();

    await waitFor(() => expect(registerStudio).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading', { name: /pending approval/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /sign in to your studio/i })).toBeNull();
  });
});
