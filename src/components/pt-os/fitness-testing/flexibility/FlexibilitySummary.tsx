'use client';

import { Fragment, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, CircleDashed, Clock, FileText } from 'lucide-react';
import { deriveFlexibility, formTest, isRecordedBattery, legacyBlobSummary, requiredFlexibilityTests, SIT_AND_REACH_ZERO_POINT_INCHES } from '@/lib/flexibility-protocol';
import type { FlexibilityDerived, FlexibilityFormState, FlexibilityTestKey, ShoulderReachResult } from '@/lib/flexibility-protocol';
import {
  flexibilityBanners, flexibilityShadows, flexibilitySummaryStates, flexibilitySummaryTone,
  flexibilityVars, flexTestHeroBg, flexTile,
} from '../fitnessTheme';
import { FLEXIBILITY_PROTOCOLS, FLEXIBILITY_TEST_ORDER } from './protocol-content';
import { flexibilityTestWatch } from './test-status';

export interface PreviousAssessment {
  date: string;
  /** The previous row's raw flexibility blob. */
  data: unknown;
}

interface SummaryProps {
  form: FlexibilityFormState;
  derived: FlexibilityDerived;
  previous?: PreviousAssessment | null;
  onBack?: () => void;
}

const OVERALL_TEXT: Record<FlexibilityDerived['overall_status'], string> = {
  all_tests_recorded: 'All tests recorded',
  follow_up_recommended: 'Follow-up recommended',
  completed_with_override: 'Completed with override',
  incomplete: 'Assessment incomplete',
};

const BANNER_SUB: Record<FlexibilityDerived['overall_status'], string> = {
  all_tests_recorded: 'All tests are recorded and within the reference range.',
  follow_up_recommended: 'One or more results are outside the reference range.',
  completed_with_override: 'Recorded with an override for tests that could not be performed.',
  incomplete: 'Some tests still need to be recorded.',
};

const SIDES = ['left', 'right'] as const;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const REACH_LABEL: Record<ShoulderReachResult, string> = {
  overlap: 'Overlap',
  touch: 'Touch',
  gap: 'Gap',
};

/** One line describing a previous assessment's flexibility data, v3 or legacy. */
function previousLine({ date, data }: PreviousAssessment): string {
  if (!isRecordedBattery(data)) return `${date} · ${legacyBlobSummary(data as Record<string, unknown>)}`;
  const d = deriveFlexibility(data);
  const q = d.tests.quadriceps;
  const h = d.tests.hamstrings;
  const x = d.tests.hip_flexors;
  const sr = d.tests.sit_and_reach;
  const sh = d.tests.shoulder_reach;
  const parts = [
    q.unable_to_complete ? 'Quadriceps: not performed' : `Quadriceps: ${q.overall_interpretation ?? 'not recorded'}`,
    h.unable_to_complete ? 'Hamstrings: not performed' : `Hamstrings L ${h.sides.left.hip_flexion_deg ?? '—'}° / R ${h.sides.right.hip_flexion_deg ?? '—'}°`,
    x.unable_to_complete ? 'Hip flexors: not performed' : `Hip flexors: ${x.sides_interpretation.left ?? '—'} / ${x.sides_interpretation.right ?? '—'}`,
    sr.unable_to_complete ? 'Sit and Reach: not performed' : (sr.score_inches == null ? 'Sit and Reach: not recorded' : `Sit and Reach ${sr.score_inches} in`),
    ...(sh ? [sh.unable_to_complete ? 'Shoulder reach: not performed'
      : sh.completed ? `Shoulder reach: ${sh.sides_interpretation.left ?? '—'} / ${sh.sides_interpretation.right ?? '—'}`
        : 'Shoulder reach: not recorded'] : []),
    OVERALL_TEXT[d.overall_status],
  ];
  return `${date} · ${parts.join(' · ')}`;
}

function ValPill({ tone, children }: { tone: 'ok' | 'watch' | 'neutral'; children: ReactNode }) {
  const style = tone === 'ok'
    ? { background: 'var(--success-bg)', color: 'var(--success-text)' }
    : tone === 'watch'
      ? { background: 'var(--warning-bg)', color: 'var(--warning-text)' }
      : { background: 'var(--bg-subtle)', color: 'var(--text-muted)' };
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-[750]" style={style}>
      {children}
    </span>
  );
}

function Sep() {
  return <span aria-hidden className="text-[12px]" style={{ color: 'var(--border-2)' }}>·</span>;
}

export function FlexibilitySummary({ form, derived, previous, onBack }: SummaryProps) {
  const required = requiredFlexibilityTests(form);
  const recordedCount = required.filter((k) => formTest(form, k).completed).length;
  const ok = derived.overall_status === 'all_tests_recorded';
  const banner = ok ? flexibilityBanners.ok : flexibilityBanners.watch;
  const kicker = required.length === 5
    ? 'All five tests at a glance'
    : required.length === 4
      ? 'All four tests at a glance'
      : `${required.length} tests at a glance`;

  const renderValue = (key: FlexibilityTestKey): ReactNode => {
    switch (key) {
      case 'quadriceps': {
        const q = form.quadriceps;
        const t = derived.tests.quadriceps;
        if (t.unable_to_complete) return <span>Not performed</span>;
        const done = (s: (typeof SIDES)[number]) => q.contact[s] != null && q.pain[s] != null && q.pelvic[s] != null;
        if (!done('left') && !done('right')) return <span>Awaiting measurement</span>;
        return (
          <>
            {SIDES.map((s, i) => {
              const d = done(s);
              const interp = d ? t.sides_interpretation[s] : null;
              const tone = !interp ? 'neutral' : interp === 'Possible tightness' ? 'watch' : 'ok';
              return (
                <Fragment key={s}>
                  {i > 0 && <Sep />}
                  <span>{cap(s)}</span>
                  <ValPill tone={tone}>{interp ?? 'Awaiting measurement'}</ValPill>
                </Fragment>
              );
            })}
          </>
        );
      }
      case 'hamstrings': {
        const h = form.hamstrings;
        const t = derived.tests.hamstrings;
        if (t.unable_to_complete) return <span>Not performed</span>;
        const done = (s: (typeof SIDES)[number]) =>
          h.angleDeg[s].trim() !== '' && h.kneeExtended[s] != null && h.pelvic[s] != null;
        const any = done('left') || done('right');
        return (
          <>
            {!any ? <span>Awaiting measurement</span> : SIDES.map((s, i) => {
              const d = done(s);
              const angle = h.angleDeg[s].trim();
              const verdict = d
                ? (t.sides_validity[s] === 'invalid_repeat' ? 'Repeat test' : t.sides_interpretation[s])
                : null;
              const tone = !d || !verdict
                ? 'neutral'
                : (t.sides_validity[s] === 'invalid_repeat' || t.sides_interpretation[s] === 'Below reference range')
                  ? 'watch'
                  : 'ok';
              return (
                <Fragment key={s}>
                  {i > 0 && <Sep />}
                  <span>{d && angle !== '' ? `${cap(s)} ${angle}°` : cap(s)}</span>
                  <ValPill tone={tone}>{verdict ?? 'Awaiting measurement'}</ValPill>
                </Fragment>
              );
            })}
            {derived.has_asymmetry && <ValPill tone="watch">Left/right difference</ValPill>}
          </>
        );
      }
      case 'hip_flexors': {
        const x = form.hipFlexors;
        const t = derived.tests.hip_flexors;
        if (t.unable_to_complete) return <span>Not performed</span>;
        const done = (s: (typeof SIDES)[number]) => x.thighPosition[s] !== '' && x.pelvic[s] != null;
        if (!done('left') && !done('right')) return <span>Awaiting measurement</span>;
        return (
          <>
            {SIDES.map((s, i) => {
              const d = done(s);
              const interp = d ? t.sides_interpretation[s] : null;
              const tone = !interp ? 'neutral' : interp === 'Possible hip flexor restriction' ? 'watch' : 'ok';
              return (
                <Fragment key={s}>
                  {i > 0 && <Sep />}
                  <span>{cap(s)}</span>
                  <ValPill tone={tone}>{interp ?? 'Awaiting measurement'}</ValPill>
                </Fragment>
              );
            })}
          </>
        );
      }
      case 'sit_and_reach': {
        const t = derived.tests.sit_and_reach;
        if (t.unable_to_complete) return <span>Not performed</span>;
        if (t.attempts.length === 0) return <span>Awaiting measurement</span>;
        if (t.best_attempt_index == null || t.best_raw_inches == null || t.score_inches == null) {
          return <ValPill tone="watch">No valid attempt yet</ValPill>;
        }
        const flagged = t.knee_bending || t.bouncing;
        return (
          <>
            <span>{t.best_raw_inches} in best valid →</span>
            <ValPill tone={flagged ? 'watch' : 'ok'}>
              {t.score_inches.toFixed(1)} in score{t.norm.category ? ` · ${t.norm.category}` : ''}
            </ValPill>
          </>
        );
      }
      case 'shoulder_reach': {
        const sh = form.shoulderReach;
        const t = derived.tests.shoulder_reach;
        if (!t) return <span>Not recorded</span>;
        if (t.unable_to_complete) return <span>Not performed</span>;
        const done = (s: (typeof SIDES)[number]) => sh.reach[s] !== '';
        if (!done('left') && !done('right')) return <span>Awaiting measurement</span>;
        return (
          <>
            {SIDES.map((s, i) => {
              const d = done(s);
              const reach = sh.reach[s];
              const interp = d ? t.sides_interpretation[s] : null;
              const tone = !interp ? 'neutral' : interp === 'Possible restriction' ? 'watch' : 'ok';
              return (
                <Fragment key={s}>
                  {i > 0 && <Sep />}
                  <span>{reach !== '' ? `${cap(s)} ${REACH_LABEL[reach]}` : cap(s)}</span>
                  <ValPill tone={tone}>{interp ?? 'Awaiting measurement'}</ValPill>
                </Fragment>
              );
            })}
          </>
        );
      }
    }
  };

  return (
    <div className="space-y-4" style={flexibilityVars(flexibilitySummaryTone)}>
      <div
        className="relative overflow-hidden rounded-[20px] border px-4 py-3.5 sm:px-[18px] sm:pb-[18px] sm:pt-4"
        style={{ background: flexTestHeroBg(flexibilitySummaryTone), borderColor: 'var(--flex-line)' }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-[70px] h-[180px] w-[180px] rounded-full"
          style={{ background: 'radial-gradient(circle, var(--flex-glow), transparent 68%)', opacity: 0.55 }}
        />
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="-ml-1.5 inline-flex items-center gap-1 rounded-[9px] px-2 text-[12.5px] font-[750] transition-colors hover:bg-white/70"
            style={{ minHeight: 44, color: 'var(--flex-ink)' }}
          >
            <ArrowLeft size={15} aria-hidden />
            All tests
          </button>
        )}
        <div className="relative z-[1] mt-1 flex items-center gap-3">
          <span
            className="grid h-12 w-12 shrink-0 place-items-center rounded-[15px] text-white"
            style={{ background: flexTile(flexibilitySummaryTone, 145), boxShadow: '0 12px 20px -11px var(--flex-a)' }}
          >
            <FileText size={22} aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="text-[20px] font-[850] leading-[1.15] tracking-[-0.025em]" style={{ color: 'var(--text-primary)' }}>Flexibility Summary</h3>
            <p className="mt-0.5 text-[12.5px] font-[600]" style={{ color: 'var(--flex-ink)', opacity: 0.85 }}>{kicker}</p>
          </div>
        </div>
      </div>

      <div
        className="relative flex flex-wrap items-center gap-3 overflow-hidden rounded-[20px] px-4 py-4 text-white sm:px-5 sm:py-[18px]"
        style={{ background: banner.bg, boxShadow: banner.shadow }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-[50px] -top-[90px] h-[220px] w-[220px] rounded-full"
          style={{ background: flexibilityBanners.glow }}
        />
        <span className="relative z-[1] grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border border-white/30 bg-white/20">
          {ok ? <CheckCircle2 size={20} aria-hidden /> : <AlertTriangle size={20} aria-hidden />}
        </span>
        <div className="relative z-[1] min-w-0">
          <p className="text-[17px] font-[820] leading-tight tracking-[-0.02em]">{OVERALL_TEXT[derived.overall_status]}</p>
          <p className="mt-0.5 text-[12.5px] text-white/80">{BANNER_SUB[derived.overall_status]}</p>
        </div>
        <span className="relative z-[1] ml-auto shrink-0 rounded-full border border-white/30 bg-white/20 px-3 py-1 text-[12px] font-[750]">
          {recordedCount} of {required.length} recorded
        </span>
      </div>

      <div className="grid gap-2">
        {FLEXIBILITY_TEST_ORDER.filter((key) => required.includes(key)).map((key) => {
          const state = formTest(form, key);
          const t = derived.tests[key];
          const watching = flexibilityTestWatch(form, derived, key);
          const rowState: 'ok' | 'watch' | 'neutral' = state.unable || watching
            ? 'watch'
            : state.completed || !!t?.completed
              ? 'ok'
              : 'neutral';
          const StateIcon = rowState === 'ok' ? Check : rowState === 'watch' ? AlertTriangle : CircleDashed;
          const iconStyle = rowState === 'ok'
            ? { background: flexibilitySummaryStates.ok.bg, boxShadow: flexibilitySummaryStates.ok.shadow, color: 'white' }
            : rowState === 'watch'
              ? { background: flexibilitySummaryStates.watch.bg, boxShadow: flexibilitySummaryStates.watch.shadow, color: 'white' }
              : { background: flexibilitySummaryStates.neutral.bg, color: 'var(--text-muted)' };
          return (
            <div
              key={key}
              className="flex items-start gap-3 rounded-[16px] border bg-[var(--bg-card)] px-3.5 py-3"
              style={{ borderColor: 'var(--border)', boxShadow: flexibilityShadows.card }}
            >
              <span
                className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[10px]"
                style={iconStyle}
              >
                <StateIcon size={15} strokeWidth={rowState === 'ok' ? 3 : 2.5} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-[780]" style={{ color: 'var(--text-primary)' }}>
                  {FLEXIBILITY_PROTOCOLS[key].name}
                </div>
                <div
                  className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] leading-[1.4]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {renderValue(key)}
                </div>
                {state.unable && state.unableReason.trim() && (
                  <p className="mt-1 text-[12px]" style={{ color: 'var(--warning-text)' }}>{state.unableReason.trim()}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {derived.override_used && (
        <div
          className="rounded-[14px] border px-3.5 py-3 text-[12.5px]"
          style={{ background: 'var(--warning-bg)', borderColor: 'var(--warning-border)', color: 'var(--text-secondary)' }}
        >
          <strong style={{ color: 'var(--warning-text)' }}>Override:</strong>{' '}
          {form.overrideReason.trim() || 'no reason recorded yet'}
        </div>
      )}

      {previous && (
        <div
          className="flex items-start gap-2 rounded-[14px] px-3.5 py-3 text-[12.5px] leading-[1.45]"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
        >
          <Clock size={15} aria-hidden className="mt-0.5 shrink-0" />
          <span>
            <strong className="font-[750]" style={{ color: 'var(--text-secondary)' }}>Previous assessment</strong>
            {' · '}
            {previousLine(previous)}
          </span>
        </div>
      )}
    </div>
  );
}

export default FlexibilitySummary;
