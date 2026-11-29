import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const apiMocks = vi.hoisted(() => ({ progress: vi.fn(), saveHabit: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: { me: { progress: apiMocks.progress, saveHabit: apiMocks.saveHabit } },
}));

const hapticMock = vi.hoisted(() => ({ triggerHaptic: vi.fn() }));
vi.mock('@/components/common/PullToRefresh/utils', () => ({ triggerHaptic: hapticMock.triggerHaptic }));

import DailyCheckin from '@/components/member/DailyCheckin';

const TODAY = '2026-11-13';

function dashboard(log: Record<string, unknown> | null = null, loggedDays = 5) {
  return { data: { today: TODAY, habits: { today: { log }, last_7_days: { logged_days: loggedDays } } } };
}

const todayLog = (over: Record<string, unknown> = {}) => ({
  log_date: TODAY, energy_level: 3, soreness_level: 2, sleep_hours: 7.5, water_ml: 2000, ...over,
});

beforeEach(() => {
  apiMocks.progress.mockReset().mockResolvedValue(dashboard());
  apiMocks.saveHabit.mockReset().mockResolvedValue({ data: todayLog({ energy_level: 4 }) });
  hapticMock.triggerHaptic.mockReset();
});

describe('DailyCheckin', () => {
  it('saves only what the member set', async () => {
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    await waitFor(() => expect(apiMocks.saveHabit).toHaveBeenCalledWith({
      log_date: TODAY, energy_level: 4,
    }));
    expect(hapticMock.triggerHaptic).toHaveBeenCalledWith(8);
    // A sighted member sees the summary; a screen-reader member hears it, and
    // focus lands there instead of falling back to the top of the page.
    const summary = await screen.findByText(/^Logged today/);
    expect(summary).toHaveAttribute('role', 'status');
    await waitFor(() => expect(summary).toHaveFocus());
  });

  it('shows the day already logged, without zeroing fields the card does not own', async () => {
    apiMocks.progress.mockResolvedValue(dashboard(todayLog(), 5));
    render(<DailyCheckin />);
    expect(await screen.findByText('Logged today · Energy 3 · Soreness 2 · 7.5 h sleep')).toBeTruthy();
    expect(screen.getByText('Last 7 days · 5 logged')).toBeTruthy();
    expect(screen.queryByText(/0 h sleep/)).toBeNull();
  });

  it('stays usable when the read fails, and omits the date it never learned', async () => {
    apiMocks.progress.mockRejectedValue(new Error('offline'));
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    await waitFor(() => expect(apiMocks.saveHabit).toHaveBeenCalledWith({ energy_level: 2 }));
    expect(screen.queryByText(/Last 7 days/)).toBeNull();
  });

  it('keeps the values and does not claim success when the save fails', async () => {
    apiMocks.saveHabit.mockRejectedValue(new Error('offline'));
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(await screen.findByText("Couldn't save. Check your connection and try again.")).toBeTruthy();
    expect(within(energy).getByRole('button', { name: '4' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/^Logged today/)).toBeNull();
    expect(screen.getByText('Last 7 days · 5 logged')).toBeTruthy();
  });

  it('counts the new day only after the first save succeeds', async () => {
    apiMocks.progress.mockResolvedValue(dashboard(null, 4));
    apiMocks.saveHabit.mockResolvedValue({ data: todayLog({ energy_level: 4 }) });
    render(<DailyCheckin />);
    const energy = await screen.findByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(await screen.findByText('Last 7 days · 5 logged')).toBeTruthy();
  });

  it('refuses a sleep value outside 0 to 24', async () => {
    render(<DailyCheckin />);
    fireEvent.change(await screen.findByLabelText('Sleep'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(await screen.findByText('Enter sleep between 0 and 24 hours.')).toBeTruthy();
    expect(apiMocks.saveHabit).not.toHaveBeenCalled();
  });

  it('refuses a negative sleep value too', async () => {
    render(<DailyCheckin />);
    fireEvent.change(await screen.findByLabelText('Sleep'), { target: { value: '-3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save check-in' }));
    expect(await screen.findByText('Enter sleep between 0 and 24 hours.')).toBeTruthy();
    expect(apiMocks.saveHabit).not.toHaveBeenCalled();
  });

  it('prefills the edit form and does not count the same day twice', async () => {
    apiMocks.progress.mockResolvedValue(dashboard(todayLog(), 5));
    render(<DailyCheckin />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const energy = screen.getByRole('group', { name: /Energy/ });
    expect(within(energy).getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Sleep')).toHaveValue('7.5');
    fireEvent.click(within(energy).getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Update check-in' }));
    expect(await screen.findByText('Last 7 days · 5 logged')).toBeTruthy();
  });

  it('cancels an edit without saving, so clearing every chip is not a dead end', async () => {
    apiMocks.progress.mockResolvedValue(dashboard(todayLog(), 5));
    render(<DailyCheckin />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const energy = screen.getByRole('group', { name: /Energy/ });
    fireEvent.click(within(energy).getByRole('button', { name: '3' }));
    expect(within(energy).getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Logged today · Energy 3 · Soreness 2 · 7.5 h sleep')).toBeTruthy();
    expect(apiMocks.saveHabit).not.toHaveBeenCalled();
  });
});
