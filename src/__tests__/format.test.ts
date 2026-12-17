import { describe, it, expect } from 'vitest';
import { dbDay, fmtDate, fmtDateMedium, fmtDateTimeMedium, fmtDayMonth, fmtMoney, toInputDate } from '@/lib/format';

describe('shared formatters', () => {
  it('formats the profile date style', () => {
    expect(fmtDateMedium(new Date(2026, 9, 21))).toBe('21 Oct 2026');
    expect(fmtDateMedium(null)).toBe('—');
    expect(fmtDateMedium('not-a-date')).toBe('not-a-date');
  });

  it('keeps a date-only string on its calendar day west of UTC', () => {
    expect(fmtDateMedium('2026-11-01')).toBe('01 Nov 2026');
    expect(fmtDayMonth('2026-11-01')).toBe('01 Nov');
  });

  it('formats timestamps with the same date style and a year', () => {
    const formatted = fmtDateTimeMedium(new Date(2026, 10, 4, 10, 56));
    expect(formatted).toContain('04 Nov 2026');
    expect(formatted).toMatch(/10:56/);
    expect(fmtDateTimeMedium(null)).toBe('—');
  });

  it('formats chart day-month labels', () => {
    expect(fmtDayMonth(new Date(2026, 9, 21))).toBe('21 Oct');
    expect(fmtDayMonth(null)).toBe('—');
  });

  it('keeps a DATE serialized at local midnight on its stored day', () => {
    // The API writes a DATE at local midnight, so its UTC day is the day
    // before. Constructing the instant locally and parsing it back must give
    // the same day in any test timezone.
    const iso = new Date(2026, 11, 5).toISOString();

    expect(fmtDate(iso)).toBe('05-12-2026');
    expect(toInputDate(iso)).toBe('2026-12-05');
    expect(dbDay(iso)).toBe('2026-12-05');
    expect(fmtDate('2026-12-05')).toBe('05-12-2026');
    expect(dbDay(null)).toBe('');
  });

  it('formats INR with Indian grouping', () => {
    expect(fmtMoney(125000)).toBe('₹1,25,000');
    expect(fmtMoney(null)).toBe('₹0');
  });
});

describe('Date/Number formatting', () => {
  it('formats Indian currency', () => {
    const fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
    expect(fmt.format(2500)).toContain('2,500');
  });

  it('formats dates correctly', () => {
    const date = new Date('2026-01-15');
    const formatted = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    expect(formatted).toContain('2026');
  });
});
