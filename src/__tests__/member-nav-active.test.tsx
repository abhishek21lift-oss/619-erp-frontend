// The Profile tab owns every member page that is not one of the four primary
// tabs. It used to be a hand-kept MORE_ROUTES list, which missed /member/ai and
// would miss the next page added under /member. These pin the prefix rule so a
// new route lights Profile without editing the bar.

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const pathname = vi.hoisted(() => ({ current: '/member/dashboard' }));

vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

vi.mock('@/lib/features-context', () => ({
  useFeatures: () => ({ features: {}, enabled: () => true, loaded: true }),
}));

vi.mock('@/components/member/memberNotifications', () => ({
  loadMemberNotifications: () => Promise.resolve([]),
}));

import MemberNav from '@/components/member/MemberNav';

const profile = () => screen.getByRole('link', { name: /profile/i });

describe('the member bottom bar active tab', () => {
  it('lights Profile on checkout, not a primary tab', () => {
    pathname.current = '/member/pay/order_123';
    render(<MemberNav />);

    expect(profile()).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page')).toHaveLength(1);
  });

  it('lights Profile on a page added after the bar was written', () => {
    pathname.current = '/member/ai';
    render(<MemberNav />);

    expect(profile()).toHaveAttribute('aria-current', 'page');
  });

  it('does not light Profile on a primary tab', () => {
    pathname.current = '/member/workout';
    render(<MemberNav />);

    expect(screen.getByRole('link', { name: /workout/i })).toHaveAttribute('aria-current', 'page');
    expect(profile()).not.toHaveAttribute('aria-current');
  });
});
