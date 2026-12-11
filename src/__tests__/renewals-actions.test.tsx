// A renewal row is a contact job: call or message the client.
//
// It used to be one link to the profile, so the two things the list exists for
// were two taps deeper. These pin the three destinations on the row — profile,
// WhatsApp, dialer — and that no action is a link inside a link.
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: { name: 'Abhishek Katiyar', organization_name: 'MY PT STUDIO' } }),
}));
vi.mock('@/components/ui', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/lib/api', () => ({
  api: { pt: { signals: vi.fn().mockResolvedValue({ data: null }) } },
}));

const dashData = {
  active_pt_clients: 12, expired_clients: 3, clients_with_balance: 2,
  overdue_clients: 0, total_monthly_pt_revenue: 90000, total_outstanding: 15000,
  today_collected: 0, today_payments: 0, revenueTrend: [],
};

vi.mock('@/lib/http', () => ({
  default: (url: string) => {
    if (url.startsWith('/api/reports/revenue-target')) {
      return Promise.resolve({
        data: {
          period: '2026-08-01', target_amount: 100000, achieved: 40000,
          balance: 60000, surplus: 0, pct: 40, locked: false, can_set: true,
        },
      });
    }
    if (url.startsWith('/api/pt-os/dashboard/ops')) {
      return Promise.resolve({
        data: {
          today_sessions: [], today_unscheduled: [], top_dues: [],
          renewals_due: [{
            id: 'c1', name: 'Ananya Iyer', mobile: '9876543210',
            trainer_name: null, package_type: 'PT', pt_end_date: '2026-12-13',
            days_left: 2, balance_amount: 0,
          }],
          session_stats: { this_month_total: 0, this_month_completed: 0, last_month_completed: 0, last_month_completed_to_date: 0 },
          trainer_sessions: [],
        },
      });
    }
    if (url.startsWith('/api/pt-os/dashboard')) return Promise.resolve({ data: dashData });
    return Promise.resolve({ data: [] });
  },
}));

import PtOsDashboard from '@/components/dashboards/PtOsDashboard';

describe('renewal rows', () => {
  it('offers profile, WhatsApp and call without nesting anchors', async () => {
    const { container } = render(<PtOsDashboard />);

    // "Do this next" also names the same client, so take the renewal row's own
    // links by destination rather than by name alone.
    const links = await screen.findAllByRole('link', { name: /Ananya Iyer/ }, { timeout: 10_000 });
    const byHref = (href: string) => links.find((a) => a.getAttribute('href') === href);
    const byLabel = (label: string) => links.find((a) => a.getAttribute('aria-label') === label);

    expect(byHref('/pt-os/clients/c1')).toBeTruthy();

    const whatsapp = byLabel('WhatsApp Ananya Iyer about renewal');
    expect(whatsapp?.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);

    expect(byLabel('Call Ananya Iyer about renewal')?.getAttribute('href')).toBe('tel:+919876543210');

    expect(container.querySelectorAll('a a')).toHaveLength(0);
  }, 30_000);
});
