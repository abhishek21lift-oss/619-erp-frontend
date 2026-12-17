/**
 * PT period extensions — the form rules before either screen calls the API.
 *
 * The server caps a manual extension at 365 days and requires a reason; a
 * closure must be a real date range of at most 365 days in the right order.
 * Pinning them here stops a client-side form from sending something the
 * endpoint will refuse.
 */

import { describe, it, expect } from 'vitest';
import {
  MAX_EXTENSION_DAYS, blankGymClosure, blankTermExtension, gymClosureSchema,
  termExtensionSchema, toGymClosurePayload, toTermExtensionPayload,
} from '@/lib/forms/schemas/termExtension';

describe('manual extension', () => {
  it('accepts whole days and a reason, and sends the server shape', () => {
    const r = termExtensionSchema.safeParse({ days: '15', reason: 'Gym closed for renovation' });
    expect(r.success).toBe(true);
    expect(r.success && toTermExtensionPayload(r.data)).toEqual({
      days: 15,
      reason: 'Gym closed for renovation',
    });
  });

  it('refuses zero, fractions, over a year, and a missing reason', () => {
    for (const days of ['0', '-1', '2.5', String(MAX_EXTENSION_DAYS + 1), '']) {
      expect(termExtensionSchema.safeParse({ days, reason: 'x' }).success, days).toBe(false);
    }
    expect(termExtensionSchema.safeParse({ days: '15', reason: '   ' }).success).toBe(false);
    expect(termExtensionSchema.safeParse({ days: '15', reason: 'x'.repeat(501) }).success).toBe(false);
  });

  it('starts blank', () => {
    expect(blankTermExtension()).toEqual({ days: '', reason: '' });
  });
});

describe('gym closure', () => {
  it('accepts an ordered date range with an optional reason', () => {
    const r = gymClosureSchema.safeParse({
      start_date: '2026-12-20', end_date: '2027-01-03', reason: '',
    });
    expect(r.success).toBe(true);
    expect(r.success && toGymClosurePayload(r.data)).toEqual({
      start_date: '2026-12-20',
      end_date: '2027-01-03',
      reason: undefined,
    });
  });

  it('accepts a single closed day', () => {
    const r = gymClosureSchema.safeParse({
      start_date: '2026-12-25', end_date: '2026-12-25', reason: 'Christmas',
    });
    expect(r.success).toBe(true);
  });

  it('refuses reversed dates, impossible dates and ranges over a year', () => {
    expect(gymClosureSchema.safeParse({
      start_date: '2026-12-20', end_date: '2026-12-19', reason: '',
    }).success).toBe(false);
    expect(gymClosureSchema.safeParse({
      start_date: '2026-02-30', end_date: '2026-03-05', reason: '',
    }).success).toBe(false);
    expect(gymClosureSchema.safeParse({
      start_date: '2026-01-01', end_date: '2027-01-02', reason: '',
    }).success).toBe(false);
  });

  it('starts blank', () => {
    expect(blankGymClosure()).toEqual({ start_date: '', end_date: '', reason: '' });
  });
});
