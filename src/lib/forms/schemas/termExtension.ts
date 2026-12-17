/**
 * Extending a PT term — manually for one client, or for everyone a gym
 * closure overlapped.
 *
 * Days are bounded to 365 (the server's own cap) and reasons to the server's
 * 500-character ceiling. Both dates are real calendar dates checked by the
 * shared `dateField` primitive; the closure must end on or after it starts.
 */

import { z } from 'zod';
import { dateField, integerField, textField } from '../primitives';

export const MAX_EXTENSION_DAYS = 365;
export const MAX_EXTENSION_REASON = 500;

export const termExtensionSchema = z.object({
  days: integerField({ label: 'Days', required: true, min: 1, max: MAX_EXTENSION_DAYS }),
  reason: textField({ label: 'Reason', required: true, maxLength: MAX_EXTENSION_REASON }),
});

export type TermExtensionValues = z.output<typeof termExtensionSchema>;
export type TermExtensionState = { days: string; reason: string };

export const blankTermExtension = (): TermExtensionState => ({ days: '', reason: '' });

export const toTermExtensionPayload = (v: TermExtensionValues) => ({
  days: v.days as number,
  reason: v.reason as string,
});

export const gymClosureSchema = z.object({
  start_date: dateField({ label: 'Closure start', required: true }),
  end_date: dateField({ label: 'Closure end', required: true }),
  reason: textField({ label: 'Reason', maxLength: MAX_EXTENSION_REASON }),
}).superRefine((v, ctx) => {
  const start = v.start_date as string | null;
  const end = v.end_date as string | null;
  if (!start || !end) return;
  if (end < start) {
    ctx.addIssue({
      code: 'custom',
      message: 'Closure end must be on or after the start date.',
      path: ['end_date'],
    });
    return;
  }
  const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;
  if (days > MAX_EXTENSION_DAYS) {
    ctx.addIssue({
      code: 'custom',
      message: `A closure cannot be longer than ${MAX_EXTENSION_DAYS} days.`,
      path: ['end_date'],
    });
  }
});

export type GymClosureValues = z.output<typeof gymClosureSchema>;
export type GymClosureState = { start_date: string; end_date: string; reason: string };

export const blankGymClosure = (): GymClosureState => ({ start_date: '', end_date: '', reason: '' });

export const toGymClosurePayload = (v: GymClosureValues) => ({
  start_date: v.start_date as string,
  end_date: v.end_date as string,
  reason: v.reason ?? undefined,
});
