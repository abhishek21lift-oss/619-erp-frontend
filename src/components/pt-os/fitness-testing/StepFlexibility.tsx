'use client';

import { useId, useMemo, useState } from 'react';
import { Check, ChevronRight, FileText, Info, Move, RefreshCw } from 'lucide-react';
import { Button, FloatInput } from '@/components/ui';
import { deriveFlexibility, buildFlexibilityPayload, formTest, legacyBlobSummary, requiredFlexibilityTests } from '@/lib/flexibility-protocol';
import type { FlexibilityDerived, FlexibilityFormState, FlexibilityTestKey } from '@/lib/flexibility-protocol';
import type { Gender } from '@/lib/fitness-calculations';
import type { AssessmentFormData } from './types';
import { StepCard } from './StepCard';
import {
  chapterAccent, flexCardBg, flexibilityHero, flexibilitySummaryStates, flexibilityTones,
  flexibilityVars, flexPendingCardBg,
} from './fitnessTheme';
import { FLEXIBILITY_PROTOCOLS, FLEXIBILITY_TEST_ORDER } from './flexibility/protocol-content';
import FlexIcon from './flexibility/FlexIcon';
import { flexibilityTestHasData, flexibilityTestWatch } from './flexibility/test-status';
import TestScreen from './flexibility/TestScreen';
import FlexibilitySummary, { type PreviousAssessment } from './flexibility/FlexibilitySummary';

const RING_RADIUS = 31;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const SIDES = ['left', 'right'] as const;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface StepFlexibilityProps {
  form: AssessmentFormData;
  set: <K extends keyof AssessmentFormData>(key: K, val: AssessmentFormData[K]) => void;
  age: number | null;
  gender: Gender | null;
  clientName?: string;
  previous?: PreviousAssessment | null;
  onSaveDraft?: () => void;
  error?: string;
}

type View = 'overview' | 'summary' | { test: FlexibilityTestKey };

/**
 * Step 7 — the K11 five-test flexibility battery.
 *
 * Overview → one test per screen (protocol beside the fields) → summary. Every
 * interpretation shown is `deriveFlexibility` on the current form state, which
 * is the same function the server runs on save — the trainer's preview cannot
 * drift from the record.
 *
 * Rows still stored in the old `{test1,test2}` shape are shown read-only until
 * the trainer chooses to re-record, so an edit can never lose them.
 */
export function StepFlexibility({ form, set, age, gender, previous, error }: StepFlexibilityProps) {
  const flex = form.flexibility;
  const [view, setView] = useState<View>('overview');
  const ringId = `flex-ring-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const patchFlex = (p: Partial<FlexibilityFormState>) => set('flexibility', { ...flex, ...p });

  const derived = useMemo<FlexibilityDerived>(
    () => deriveFlexibility(buildFlexibilityPayload(flex), { age, gender }),
    [flex, age, gender],
  );

  const required = requiredFlexibilityTests(flex);
  const totalTests = required.length;
  const recordedCount = required.filter((k) => formTest(flex, k).completed).length;
  const anyUnable = required.some((k) => formTest(flex, k).unable);
  const mustOverride = required.some((k) => { const t = formTest(flex, k); return !t.completed && !t.unable; });

  /* ── Legacy rows: read-only until re-recorded ─────────────────────────── */
  if (!flex.recording) {
    const blob = flex.legacy ?? {};
    const legacy = (['test1', 'test2'] as const)
      .map((k) => (blob[k] && typeof blob[k] === 'object' ? blob[k] as Record<string, unknown> : {}))
      .filter((t) => Object.keys(t).length > 0);
    return (
      <StepCard
        icon={Move}
        accent={chapterAccent[7]}
        title="Flexibility & Mobility"
        description="Recorded with the earlier two-test workflow"
        badge="Step 7 of 7"
      >
        <div className="rounded-[18px] p-5" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
          <p className="text-[12px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Recorded (read-only)</p>
          {legacy.length ? (
            <ul className="mt-3 space-y-2">
              {legacy.map((t, i) => (
                <li key={i} className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  <strong>{String(t.testType ?? t.customTestType ?? 'Test')}</strong>
                  {' — '}
                  {[
                    t.left ? `L ${String(t.left)} cm` : '',
                    t.right ? `R ${String(t.right)} cm` : '',
                    t.rom ? `ROM ${String(t.rom)}°` : '',
                    t.score ? `score ${String(t.score)}/10` : '',
                  ].filter(Boolean).join(' · ') || 'no measurements'}
                  {t.limitationNotes ? <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>{String(t.limitationNotes)}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[13px]" style={{ color: 'var(--text-muted)' }}>{legacyBlobSummary(blob)}</p>
          )}
          <Button
            variant="outline" size="sm" className="mt-3"
            iconLeft={<RefreshCw size={13} />}
            onClick={() => { patchFlex({ recording: true }); setView('overview'); }}
          >
            Re-record with the current protocol
          </Button>
        </div>
        {error && <p className="mt-3 text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
      </StepCard>
    );
  }

  const ringRatio = totalTests > 0 ? Math.min(1, recordedCount / totalTests) : 0;

  const valueLine = (key: FlexibilityTestKey): string => {
    switch (key) {
      case 'quadriceps': {
        const q = flex.quadriceps;
        const t = derived.tests.quadriceps;
        if (t.unable_to_complete) return '';
        const measured = SIDES.filter((s) => q.contact[s] != null && q.pain[s] != null && q.pelvic[s] != null);
        if (!measured.length) return 'In progress';
        const tight = measured.filter((s) => t.sides_interpretation[s] === 'Possible tightness');
        if (tight.length) return `${tight.map(cap).join(' and ')} side: possible tightness`;
        return measured.length === 2 ? 'Left and right normal' : `${cap(measured[0])} side normal`;
      }
      case 'hamstrings': {
        const h = flex.hamstrings;
        const t = derived.tests.hamstrings;
        if (t.unable_to_complete) return '';
        const asym = derived.has_asymmetry ? ' · asymmetry detected' : '';
        const measured = SIDES.filter((s) => h.angleDeg[s].trim() !== '' && h.kneeExtended[s] != null && h.pelvic[s] != null);
        if (!measured.length) return `In progress${asym}`;
        const angles = [
          `L ${measured.includes('left') ? `${h.angleDeg.left.trim()}°` : '—'}`,
          `R ${measured.includes('right') ? `${h.angleDeg.right.trim()}°` : '—'}`,
        ].join(' · ');
        const flagged = measured.find((s) =>
          t.sides_validity[s] === 'invalid_repeat' || t.sides_interpretation[s] === 'Below reference range');
        const flag = flagged
          ? `${flagged} ${t.sides_validity[flagged] === 'invalid_repeat' ? 'repeat test' : 'below range'}`
          : '';
        return `${angles}${flag ? ` · ${flag}` : ''}${asym}`;
      }
      case 'hip_flexors': {
        const x = flex.hipFlexors;
        const t = derived.tests.hip_flexors;
        if (t.unable_to_complete) return '';
        const measured = SIDES.filter((s) => x.thighPosition[s] !== '' && x.pelvic[s] != null);
        if (!measured.length) return 'In progress';
        const sides = SIDES.map((s) => (measured.includes(s) ? t.sides_interpretation[s] ?? '—' : '—'));
        return `L ${sides[0]} / R ${sides[1]}`;
      }
      case 'sit_and_reach': {
        const t = derived.tests.sit_and_reach;
        if (t.unable_to_complete) return '';
        if (t.attempts.length === 0) return 'In progress';
        if (t.score_inches == null) return 'No valid attempt yet';
        return `${t.score_inches} in`;
      }
      case 'shoulder_reach': {
        const sh = flex.shoulderReach;
        const t = derived.tests.shoulder_reach;
        if (!t || t.unable_to_complete) return '';
        const measured = SIDES.filter((s) => sh.reach[s] !== '');
        if (!measured.length) return 'In progress';
        const sides = SIDES.map((s) => (measured.includes(s) ? t.sides_interpretation[s] ?? '—' : '—'));
        return `L ${sides[0]} / R ${sides[1]}`;
      }
    }
  };

  return (
    <StepCard
      icon={Move}
      accent={chapterAccent[7]}
      title="Flexibility & Mobility"
      description="The K11 five-test battery"
      badge="Step 7 of 7"
    >
      {typeof view === 'object' ? (
        <TestScreen
          key={view.test}
          test={view.test}
          form={flex}
          patchFlex={patchFlex}
          derived={derived}
          onBack={() => setView('overview')}
        />
      ) : view === 'summary' ? (
        <FlexibilitySummary
          form={flex}
          derived={derived}
          previous={previous}
          onBack={() => setView('overview')}
        />
      ) : (
        <div className="space-y-4">
          <div
            className="relative overflow-hidden rounded-[20px] px-4 py-4 sm:px-[18px] sm:py-[18px]"
            style={{ background: flexibilityHero.bg, boxShadow: flexibilityHero.shadow }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -right-[60px] -top-[130px] h-[260px] w-[260px] rounded-full"
              style={{ background: flexibilityHero.glowWarm }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -bottom-[140px] left-[28%] h-[200px] w-[200px] rounded-full"
              style={{ background: flexibilityHero.glowRose }}
            />
            <div className="relative z-[1] flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] sm:h-12 sm:w-12 sm:rounded-[15px]"
                  style={{ background: flexibilityHero.tile, color: flexibilityHero.tileInk, boxShadow: flexibilityHero.tileShadow }}
                >
                  <Move size={22} aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[12px] font-[750] uppercase tracking-[0.13em]" style={{ color: flexibilityHero.eyebrow }}>Step 7 of 7</p>
                  <h3 className="mt-0.5 text-[19px] font-[850] leading-[1.15] tracking-[-0.025em] text-white sm:text-[21px]">Flexibility &amp; Mobility</h3>
                  <p className="mt-1 text-[12.5px] font-[500] sm:text-[13px]" style={{ color: flexibilityHero.sub }}>
                    {totalTests} quick tests · K11 battery
                  </p>
                </div>
              </div>
              <div
                role="progressbar"
                aria-valuenow={recordedCount}
                aria-valuemin={0}
                aria-valuemax={totalTests}
                aria-label={`${recordedCount} of ${totalTests} tests recorded`}
                className="relative h-16 w-16 shrink-0 sm:h-[78px] sm:w-[78px]"
              >
                <svg viewBox="0 0 78 78" className="h-full w-full" aria-hidden="true">
                  <defs>
                    <linearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
                      {flexibilityHero.ringStops.map(([offset, color]) => (
                        <stop key={offset} offset={offset} stopColor={color} />
                      ))}
                    </linearGradient>
                  </defs>
                  <circle cx="39" cy="39" r={RING_RADIUS} fill="none" stroke={flexibilityHero.ringTrack} strokeWidth="8" />
                  <circle
                    cx="39"
                    cy="39"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={`url(#${ringId})`}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${RING_CIRCUMFERENCE * ringRatio} ${RING_CIRCUMFERENCE}`}
                    transform="rotate(-90 39 39)"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center leading-[1.05]">
                  <strong className="text-[16px] font-[850] tracking-[-0.02em] text-white sm:text-[19px]">{recordedCount}/{totalTests}</strong>
                  <span className="mt-0.5 text-[12px] font-[650]" style={{ color: flexibilityHero.ringSub }}>done</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] font-[800] uppercase tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>Your tests</span>
            <Button
              variant="secondary"
              size="sm"
              className="rounded-full"
              iconLeft={<FileText size={14} />}
              onClick={() => setView('summary')}
            >
              Summary
            </Button>
          </div>

          <div className="grid gap-2.5">
            {FLEXIBILITY_TEST_ORDER.map((key) => {
              const content = FLEXIBILITY_PROTOCOLS[key];
              const tone = flexibilityTones[key];
              const state = formTest(flex, key);
              const t = derived.tests[key];
              const hasData = flexibilityTestHasData(flex, key);
              const watching = flexibilityTestWatch(flex, derived, key);
              const optional = !required.includes(key);
              const recorded = state.completed || state.unable;
              const pending = !recorded && !hasData;
              const sub = state.unable
                ? `Not performed: ${state.unableReason.trim() || 'reason missing'}`
                : state.completed || hasData || !!t?.completed
                  ? valueLine(key)
                  : optional
                    ? 'Optional for this older record'
                    : 'Not recorded yet';
              const subTone = state.unable || watching ? 'warning' : pending ? 'muted' : 'ok';
              const subColor = subTone === 'warning' ? 'var(--warning-text)'
                : subTone === 'ok' ? 'var(--success-text)' : 'var(--text-muted)';
              const editCta = recorded;
              const action = recorded ? 'Edit' : optional ? 'Add' : hasData ? 'Continue' : 'Start';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView({ test: key })}
                  className="group flex w-full items-center gap-3 rounded-[18px] border px-3.5 py-3 text-left transition-transform duration-150 hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  style={{
                    ...flexibilityVars(tone),
                    background: pending ? flexPendingCardBg(tone) : flexCardBg(tone),
                    borderColor: 'var(--flex-line)',
                    borderStyle: pending ? 'dashed' : 'solid',
                    boxShadow: '0 10px 22px -20px var(--flex-glow)',
                  }}
                >
                  <span
                    className="relative grid h-11 w-11 shrink-0 place-items-center rounded-[14px]"
                    style={pending
                      ? {
                        background: 'var(--bg-card)', color: 'var(--flex-a)',
                        border: '1.5px solid var(--flex-line)', boxShadow: '0 6px 14px -10px var(--flex-glow)',
                      }
                      : {
                        background: 'linear-gradient(145deg, var(--flex-b), var(--flex-a))', color: 'white',
                        boxShadow: '0 10px 18px -10px var(--flex-a)',
                      }}
                  >
                    <FlexIcon test={key} size={20} />
                    {state.completed && (
                      <span
                        className="absolute -bottom-1 -right-1 grid h-[19px] w-[19px] place-items-center rounded-full border-2 border-white text-white"
                        style={{ background: flexibilitySummaryStates.ok.bg, boxShadow: '0 4px 8px -4px var(--flex-a)' }}
                      >
                        <Check size={10} strokeWidth={3.4} aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-[750] leading-[1.3] tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>
                      {content.name}
                    </span>
                    <span
                      className="mt-0.5 block text-[12.5px] leading-[1.35]"
                      style={{ color: subColor, fontWeight: subTone === 'muted' ? 550 : 650 }}
                    >
                      {sub}
                    </span>
                  </span>
                  <span
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-[12.5px] font-[750]"
                    style={editCta
                      ? {
                        background: 'var(--bg-card)', color: 'var(--flex-ink)',
                        border: '1px solid var(--bg-card)', boxShadow: '0 6px 12px -9px var(--flex-glow)',
                      }
                      : {
                        background: 'linear-gradient(140deg, var(--flex-b), var(--flex-a))', color: 'white',
                        boxShadow: '0 8px 16px -9px var(--flex-a)',
                      }}
                  >
                    {action}
                    {!editCta && <ChevronRight size={12} aria-hidden />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 px-1 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            <Info size={15} aria-hidden className="shrink-0" />
            <span>Tap a test to record it — results save with the assessment.</span>
          </div>

          {(anyUnable || mustOverride) && (
            <div className="rounded-[16px] p-4" style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' }}>
              <FloatInput
                label={anyUnable
                  ? 'Override reason (required — a test could not be performed)'
                  : 'Override reason (required when a test is left incomplete)'}
                value={flex.overrideReason}
                onChange={(v) => patchFlex({ overrideReason: v })}
                multiline
                autoGrow
                maxLength={500}
              />
            </div>
          )}
        </div>
      )}

      {error && <p className="mt-3 text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </StepCard>
  );
}

export default StepFlexibility;
