'use client';

import { useState } from 'react';
import { ArrowLeft, Check, PenLine, RotateCcw, ShieldAlert } from 'lucide-react';
import { Button, Disclosure, FloatInput } from '@/components/ui';
import { flexibilityTestIssues, formTest, FLEXIBILITY_FORM_KEY } from '@/lib/flexibility-protocol';
import type { FlexibilityDerived, FlexibilityFormState, FlexibilityTestKey } from '@/lib/flexibility-protocol';
import {
  flexibilityPrimary, flexibilitySafety, flexibilityTones, flexibilityVars, flexTestHeroBg, flexTile,
} from '../fitnessTheme';
import { FLEXIBILITY_PROTOCOLS } from './protocol-content';
import { flexibilityTestHasData, flexibilityTestWatch } from './test-status';
import FlexIcon from './FlexIcon';
import { NotesField } from './fields';
import QuadricepsFields from './QuadricepsFields';
import HamstringsFields from './HamstringsFields';
import HipFlexorsFields from './HipFlexorsFields';
import SitAndReachFields from './SitAndReachFields';
import ShoulderReachFields from './ShoulderReachFields';

interface TestScreenProps {
  test: FlexibilityTestKey;
  form: FlexibilityFormState;
  patchFlex: (p: Partial<FlexibilityFormState>) => void;
  derived: FlexibilityDerived;
  onBack: () => void;
}

function Bullets({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <div>
      <p className="text-[12px] font-[750] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>{title}</p>
      <Tag className={`mt-1.5 space-y-1 pl-4 text-[12px] leading-[1.5] ${ordered ? 'list-decimal' : 'list-disc'}`} style={{ color: 'var(--text-secondary)' }}>
        {items.map((i) => <li key={i}>{i}</li>)}
      </Tag>
    </div>
  );
}

/**
 * One test at a time: safety above the fields, the procedure one tap away.
 * Completion is an explicit trainer decision because only the trainer can see
 * that the procedure was followed.
 */
export function TestScreen({ test, form, patchFlex, derived, onBack }: TestScreenProps) {
  const content = FLEXIBILITY_PROTOCOLS[test];
  const tone = flexibilityTones[test];
  const state = formTest(form, test);
  const slice = form[FLEXIBILITY_FORM_KEY[test]];
  const [issues, setIssues] = useState<string[]>([]);
  const [showNote, setShowNote] = useState(() => slice.notes.trim() !== '');
  const [showReason, setShowReason] = useState(() => state.unable || state.unableReason.trim() !== '');

  const hasData = flexibilityTestHasData(form, test);
  const watching = flexibilityTestWatch(form, derived, test);
  const pill = state.unable
    ? { text: 'Unable to complete', color: 'var(--warning-text)', bg: 'var(--warning-bg)', border: 'transparent', dot: true }
    : !state.completed && !hasData
      ? { text: 'In progress', color: 'var(--text-muted)', bg: 'var(--bg-card)', border: 'var(--border)', dot: false }
      : watching
        ? { text: 'Check result', color: 'var(--warning-text)', bg: 'var(--warning-bg)', border: 'transparent', dot: true }
        : { text: 'Within range', color: 'var(--success-text)', bg: 'var(--success-bg)', border: 'transparent', dot: true };

  const mark = (p: Partial<FlexibilityFormState['quadriceps']>) => {
    // One union-typed setter: the protocol key picks the form slice.
    patchFlex({ [FLEXIBILITY_FORM_KEY[test]]: { ...slice, ...p } } as Partial<FlexibilityFormState>);
  };

  const complete = () => {
    const missing = flexibilityTestIssues(form, test);
    setIssues(missing);
    if (missing.length) return;
    mark({ completed: true, unable: false });
    onBack();
  };

  const recordUnable = () => {
    if (!state.unableReason.trim()) { setIssues(['Enter the reason this test could not be performed.']); return; }
    setIssues([]);
    mark({ unable: true, completed: false });
    onBack();
  };

  const fields = test === 'quadriceps' ? (
    <QuadricepsFields
      state={form.quadriceps}
      derived={derived.tests.quadriceps.unable_to_complete ? null : derived.tests.quadriceps}
      patch={(p) => patchFlex({ quadriceps: { ...form.quadriceps, ...p } })}
    />
  ) : test === 'hamstrings' ? (
    <HamstringsFields
      state={form.hamstrings}
      derived={derived.tests.hamstrings.unable_to_complete ? null : derived.tests.hamstrings}
      patch={(p) => patchFlex({ hamstrings: { ...form.hamstrings, ...p } })}
    />
  ) : test === 'hip_flexors' ? (
    <HipFlexorsFields
      state={form.hipFlexors}
      derived={derived.tests.hip_flexors.unable_to_complete ? null : derived.tests.hip_flexors}
      patch={(p) => patchFlex({ hipFlexors: { ...form.hipFlexors, ...p } })}
    />
  ) : test === 'sit_and_reach' ? (
    <SitAndReachFields
      state={form.sitAndReach}
      derived={derived.tests.sit_and_reach.unable_to_complete ? null : derived.tests.sit_and_reach}
      patch={(p) => patchFlex({ sitAndReach: { ...form.sitAndReach, ...p } })}
    />
  ) : (
    <ShoulderReachFields
      state={form.shoulderReach}
      derived={derived.tests.shoulder_reach?.unable_to_complete ? null : (derived.tests.shoulder_reach ?? null)}
      patch={(p) => patchFlex({ shoulderReach: { ...form.shoulderReach, ...p } })}
    />
  );

  return (
    <div className="space-y-4" style={flexibilityVars(tone)}>
      <div
        className="relative overflow-hidden rounded-[20px] border px-4 py-4 sm:px-[18px] sm:pb-[18px]"
        style={{ background: flexTestHeroBg(tone), borderColor: 'var(--flex-line)' }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-[70px] h-[180px] w-[180px] rounded-full"
          style={{ background: 'radial-gradient(circle, var(--flex-glow), transparent 68%)', opacity: 0.55 }}
        />
        <div className="relative z-[1] flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="-ml-1.5 inline-flex items-center gap-1 rounded-[9px] px-2 text-[12.5px] font-[750] transition-colors hover:bg-white/70"
            style={{ minHeight: 44, color: 'var(--flex-ink)' }}
          >
            <ArrowLeft size={15} aria-hidden />
            All tests
          </button>
          <span
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-[750]"
            style={{ background: pill.bg, color: pill.color, border: `1px solid ${pill.border}` }}
          >
            {pill.dot && <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: 'currentColor' }} />}
            {pill.text}
          </span>
        </div>
        <div className="relative z-[1] mt-1 flex items-center gap-3">
          <span
            className="grid h-12 w-12 shrink-0 place-items-center rounded-[15px] text-white"
            style={{ background: flexTile(tone, 145), boxShadow: '0 12px 20px -11px var(--flex-a)' }}
          >
            <FlexIcon test={test} size={22} />
          </span>
          <div className="min-w-0">
            <h3 className="text-[20px] font-[850] leading-[1.15] tracking-[-0.025em]" style={{ color: 'var(--text-primary)' }}>{content.name}</h3>
            <p className="mt-0.5 text-[12.5px] font-[600]" style={{ color: 'var(--flex-ink)', opacity: 0.85 }}>{content.kicker}</p>
          </div>
        </div>
      </div>

      {/* Safety is the one part of the protocol a test cannot be run without
          reading first, so it stays on the page; the rest is one tap away. */}
      <div
        className="flex items-center gap-2.5 rounded-[14px] border px-3 py-2.5"
        style={{ background: flexibilitySafety.bg, borderColor: 'var(--warning-border)' }}
      >
        <span
          className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] text-white"
          style={{ background: flexibilitySafety.icon, boxShadow: flexibilitySafety.iconShadow }}
        >
          <ShieldAlert size={14} aria-hidden />
        </span>
        <div className="min-w-0 space-y-0.5">
          {content.safety.map((warning) => (
            <p key={warning} className="text-[12.5px] font-[550] leading-[1.4]" style={{ color: 'var(--warning-text)' }}>{warning}</p>
          ))}
        </div>
      </div>

      <Disclosure
        summary="Instructions — how to perform this test"
        className="[&>summary]:min-h-[44px] [&>summary]:w-fit [&>summary]:rounded-full [&>summary]:border [&>summary]:border-[var(--border)] [&>summary]:bg-[var(--bg-card)] [&>summary]:px-3.5 [&>summary]:font-[750] [&>summary]:shadow-[var(--shadow-xs)] [&>summary]:hover:bg-[var(--flex-s1)]"
      >
        <div className="space-y-3">
          <Bullets title="Equipment" items={content.equipment} />
          <Bullets title="Positioning" items={content.positioning} />
          <Bullets title="Procedure" items={content.procedure} ordered />
        </div>
      </Disclosure>

      <div className="space-y-4">
        {fields}

        {issues.length > 0 && (
          <div className="rounded-[14px] p-3" style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' }} role="alert">
            <p className="text-[12px] font-[750] uppercase tracking-wider" style={{ color: 'var(--danger-text)' }}>Not ready to complete</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              {issues.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {state.completed ? (
            <>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 text-[12px] font-[750]"
                style={{ minHeight: 44, background: 'var(--success-bg)', color: 'var(--success-text)' }}
              >
                <Check size={14} aria-hidden />
                Marked complete
              </span>
              <Button variant="outline" size="md" iconLeft={<RotateCcw size={14} />} onClick={() => mark({ completed: false })}>
                Retake
              </Button>
            </>
          ) : (
            <Button
              size="md"
              iconLeft={<Check size={15} />}
              onClick={complete}
              className="border-0 hover:brightness-105"
              style={{ background: flexibilityPrimary.bg, boxShadow: flexibilityPrimary.shadow }}
            >
              Mark complete
            </Button>
          )}
          <Button
            variant="secondary"
            size="md"
            iconLeft={<PenLine size={14} />}
            aria-expanded={showNote}
            onClick={() => setShowNote((v) => !v)}
          >
            Add note
          </Button>
          <span className="flex-1" />
          <Button
            variant="ghost"
            size="md"
            aria-expanded={showReason}
            onClick={() => setShowReason((v) => !v)}
          >
            Can’t perform test
          </Button>
        </div>

        {showNote && (
          <div className="rounded-[14px] p-3" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <NotesField value={slice.notes} onChange={(v) => mark({ notes: v })} />
          </div>
        )}

        {showReason && (
          <div className="space-y-2.5 rounded-[16px] p-3" style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' }}>
            <FloatInput
              label="Reason this test could not be performed"
              value={state.unableReason}
              onChange={(v) => mark({ unableReason: v })}
              maxLength={500}
            />
            <div className="flex justify-end">
              <Button variant="outline" size="sm" iconLeft={<ShieldAlert size={13} />} onClick={recordUnable}>
                {state.unable ? 'Update reason' : 'Record as unable'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default TestScreen;
