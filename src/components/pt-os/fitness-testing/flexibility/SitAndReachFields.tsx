'use client';

import { Plus, Trash2 } from 'lucide-react';
import { SIT_AND_REACH_ZERO_POINT_INCHES } from '@/lib/flexibility-protocol';
import type { AbleSitAndReach, FlexibilityFormState } from '@/lib/flexibility-protocol';
import { Button } from '@/components/ui';
import { flexibilityShadows } from '../fitnessTheme';
import {
  MeasurementInput, ResultStrip, Segmented, SegChoice, YesNoChips, type ResultTone,
} from './fields';

const MAX_ATTEMPTS = 3;

/** Same category bands as fitnessTheme.categoryPill, on the white result strip. */
function categoryColor(category: string): string {
  if (['Superior', 'Excellent', 'Very Good', 'Good', 'Well Above Average'].includes(category)) {
    return 'var(--success-text)';
  }
  if (['Fair', 'Above Average', 'Average'].includes(category)) return 'var(--warning-text)';
  return 'var(--danger-text)';
}

interface Props {
  state: FlexibilityFormState['sitAndReach'];
  /** null when the test is marked unable — nothing is derived then. */
  derived: AbleSitAndReach | null;
  patch: (p: Partial<FlexibilityFormState['sitAndReach']>) => void;
}

/** YMCA Sit and Reach, scored against the box's 15-inch zero point. */
export function SitAndReachFields({ state: s, derived, patch }: Props) {
  const setAttempt = (index: number, p: Partial<{ inches: string; valid: boolean }>) =>
    patch({ attempts: s.attempts.map((a, i) => (i === index ? { ...a, ...p } : a)) });

  const measured = !!derived && derived.attempts.length > 0;
  const score = derived?.score_inches ?? null;
  const norm = derived?.norm ?? null;
  const flagged = !!derived && measured && (derived.best_attempt_index == null || derived.knee_bending || derived.bouncing);
  const tone: ResultTone = !derived || !measured ? 'info' : flagged ? 'watch' : 'ok';

  return (
    <div className="space-y-4">
      <div
        className="overflow-hidden rounded-[18px] border bg-[var(--bg-card)]"
        style={{ borderColor: 'var(--flex-line, var(--border))', boxShadow: flexibilityShadows.card }}
      >
        <div className="space-y-2.5 px-4 pb-3 pt-4">
          {s.attempts.map((a, i) => (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2.5 sm:grid-cols-[76px_minmax(0,1fr)_auto_auto]"
            >
              <span
                className="col-span-3 text-[13px] font-[750] sm:col-span-1"
                style={{ color: 'var(--flex-ink, var(--brand))' }}
              >
                Attempt {i + 1}
              </span>
              <MeasurementInput
                ariaLabel={`Attempt ${i + 1} reach`}
                value={a.inches}
                onChange={(v) => setAttempt(i, { inches: v })}
                suffix="in"
                min={0}
                max={60}
                className="w-full min-w-0"
              />
              <Segmented ariaLabel={`Attempt ${i + 1} validity`}>
                <SegChoice selected={a.valid} onClick={() => setAttempt(i, { valid: true })}>Valid</SegChoice>
                <SegChoice selected={!a.valid} onClick={() => setAttempt(i, { valid: false })}>Invalid</SegChoice>
              </Segmented>
              {s.attempts.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove attempt ${i + 1}`}
                  onClick={() => patch({ attempts: s.attempts.filter((_, j) => j !== i) })}
                  className="grid place-items-center rounded-[10px] transition-colors hover:bg-[var(--flex-s2,var(--bg-hover))]"
                  style={{ width: 44, height: 44, color: 'var(--text-muted)' }}
                >
                  <Trash2 size={15} aria-hidden />
                </button>
              ) : (
                <span aria-hidden className="w-10" />
              )}
            </div>
          ))}
          {s.attempts.length < MAX_ATTEMPTS && (
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 text-[var(--flex-ink,var(--brand))]"
              iconLeft={<Plus size={13} />}
              onClick={() => patch({ attempts: [...s.attempts, { inches: '', valid: true }] })}
            >
              Add attempt
            </Button>
          )}
        </div>
        <hr className="border-0 border-t" style={{ borderColor: 'var(--flex-line, var(--border))' }} />
        <div
          className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3"
          style={{ background: 'var(--flex-s1, var(--bg-subtle))' }}
        >
          <YesNoChips
            label="Knees bent"
            ariaLabel="Knees bent during any attempt"
            value={s.kneeBending}
            onChange={(v) => patch({ kneeBending: v === true })}
          />
          <YesNoChips
            label="Bouncing"
            ariaLabel="Bouncing / ballistic reach"
            value={s.bouncing}
            onChange={(v) => patch({ bouncing: v === true })}
          />
        </div>
      </div>

      {derived ? (
        <ResultStrip tone={tone}>
          {!measured ? (
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Awaiting measurement</p>
          ) : derived.best_attempt_index == null || score == null ? (
            <p className="w-full text-[12.5px] font-[600]" style={{ color: 'var(--warning-text)' }}>
              No valid attempt yet: at least one attempt must be marked valid.
            </p>
          ) : (
            <>
              <span className="text-[15px] font-[850] tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>
                {derived.best_raw_inches} in
              </span>
              <span
                className="inline-flex items-center rounded-full bg-[var(--bg-card)] px-2.5 py-1 text-[12px] font-[600]"
                style={{ color: 'var(--text-muted)' }}
              >
                best valid
              </span>
              <span className="text-[12px] font-[700]" style={{ color: 'var(--text-muted)' }} aria-hidden>→</span>
              <span className="text-[15px] font-[850] tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>
                {score.toFixed(1)} in score
              </span>
              {norm?.category && (
                <span
                  className="inline-flex items-center rounded-full bg-[var(--bg-card)] px-2.5 py-1 text-[12px] font-[800]"
                  style={{ color: categoryColor(norm.category) }}
                >
                  {norm.category}
                </span>
              )}
              <p className="w-full text-[12px] leading-[1.4]" style={{ color: 'var(--text-muted)' }}>
                Attempt {derived.best_attempt_index + 1} · {derived.best_raw_inches} − {SIT_AND_REACH_ZERO_POINT_INCHES} ={' '}
                {score.toFixed(1)} in · Norm:{' '}
                {norm?.category ? `${norm.category} — ${norm.message}` : (norm?.message ?? 'Norm classification unavailable')}
              </p>
            </>
          )}
        </ResultStrip>
      ) : (
        <ResultStrip tone="info" unavailable />
      )}
    </div>
  );
}

export default SitAndReachFields;
