'use client';

// One section of the Client Interview: a light card, the question the trainer
// is about to ask, and the controls that record the answer.
//
// Text controls are textareas, not one-line inputs: these are answers to a
// conversation, and the trainer is writing down what was said. The chip list
// is the shared MultiSelectChips so a barrier is toggled the same way the rest
// of the product toggles a set of choices.
//
// Whether a section is answered is shown in emerald with a word as well as a
// mark, so it does not rely on colour alone.

import { useId } from 'react';
import Link from 'next/link';
import { Check, HeartPulse, Pencil } from 'lucide-react';
import { MultiSelectChips } from '@/components/pt-os/MultiSelectChips';
import {
  NumberField, SelectField, TextAreaField, useStandaloneField,
} from '@/components/ui/form';
import { indigo, rgba, semantic } from '@/lib/palette';
import {
  sectionAnswered, visibleControls,
  type Answers, type InterviewControl, type InterviewField, type InterviewSection as Section,
} from './questions';

export function InterviewSection({
  section, index, answers, onChange,
}: {
  section: Section;
  index: number;
  answers: Answers;
  onChange: (field: InterviewField, next: string | string[]) => void;
}) {
  const titleId = useId();
  const progress = sectionAnswered(section, answers);
  const complete = progress.total > 0 && progress.answered === progress.total;

  return (
    <section
      id={`section-${section.id}`}
      aria-labelledby={titleId}
      className="scroll-mt-24 border-b pb-7 last:border-b-0 last:pb-0"
      style={{ borderColor: 'var(--border)' }}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-display text-[12px] font-[700] tracking-[0.03em]" style={{ color: 'var(--warning-text)' }}>
              {String(index + 1).padStart(2, '0')} · {section.label}
            </span>
            {complete && (
              <span className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[12px] font-[750]"
                style={{ background: rgba(semantic.success, 0.12), border: `1px solid ${rgba(semantic.success, 0.18)}`, color: semantic.successLo }}>
                <Check size={11} strokeWidth={3} aria-hidden /> Answered
              </span>
            )}
            {!complete && progress.total > 0 && progress.answered > 0 && (
              <span className="ml-auto shrink-0 text-[12px] font-[750] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {progress.answered}/{progress.total}
              </span>
            )}
          </div>
          <h2 id={titleId} className="mt-0.5 font-display text-[19px] font-[700] leading-snug tracking-[-0.018em]"
            style={{ color: 'var(--text-primary)', textWrap: 'balance' }}>
            {section.prompt}
          </h2>
        </div>
      </div>

      <div className="mt-3.5 space-y-4">
        {visibleControls(section, answers).map((control) => (
          <Control key={control.key} control={control} value={answers[control.key]} onChange={onChange} />
        ))}
      </div>
    </section>
  );
}

/** One answer. Its own component because the field hook is one per control. */
function Control({
  control, value, onChange,
}: {
  control: InterviewControl;
  value: string | string[];
  onChange: (field: InterviewField, next: string | string[]) => void;
}) {
  if (control.kind === 'chips') {
    return (
      <ChipsControl control={control} value={Array.isArray(value) ? value : []}
        onChange={(next) => onChange(control.key, next)} />
    );
  }
  if (control.kind === 'select') {
    return (
      <SelectControl control={control} value={typeof value === 'string' ? value : ''}
        onChange={(next) => onChange(control.key, next)} />
    );
  }
  if (control.kind === 'number') {
    return (
      <NumberControl control={control} value={typeof value === 'string' ? value : ''}
        onChange={(next) => onChange(control.key, next)} />
    );
  }
  return (
    <TextControl control={control} value={typeof value === 'string' ? value : ''}
      onChange={(next) => onChange(control.key, next)} />
  );
}

function TextControl({
  control, value, onChange,
}: {
  control: Extract<InterviewControl, { kind: 'text' }>;
  value: string;
  onChange: (next: string) => void;
}) {
  const field = useStandaloneField<string>(control.key, value, onChange);
  return (
    <TextAreaField
      field={field}
      label={control.label}
      description={control.hint}
      rows={control.rows ?? 3}
      maxLength={control.maxLength}
      showCount={Boolean(control.maxLength)}
    />
  );
}

function SelectControl({
  control, value, onChange,
}: {
  control: Extract<InterviewControl, { kind: 'select' }>;
  value: string;
  onChange: (next: string) => void;
}) {
  const field = useStandaloneField<string>(control.key, value, onChange);
  return (
    <SelectField
      field={field}
      label={control.label}
      description={control.hint}
      options={control.options}
    />
  );
}

function NumberControl({
  control, value, onChange,
}: {
  control: Extract<InterviewControl, { kind: 'number' }>;
  value: string;
  onChange: (next: string) => void;
}) {
  const field = useStandaloneField<string>(control.key, value, onChange);
  return (
    <NumberField
      field={field}
      label={control.label}
      description={control.hint}
      mode={control.mode}
      min={control.min}
      max={control.max}
      step={control.step}
      suffix={control.suffix}
    />
  );
}

function ChipsControl({
  control, value, onChange,
}: {
  control: Extract<InterviewControl, { kind: 'chips' }>;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const labelId = useId();
  const hintId = useId();
  return (
    <div role="group" aria-labelledby={labelId} aria-describedby={hintId}>
      <p id={labelId} className="text-[13px] font-[720]" style={{ color: 'var(--text-primary)' }}>
        {control.label}
      </p>
      <p id={hintId} className="mb-2.5 mt-0.5 text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
        {control.hint}
      </p>
      <MultiSelectChips value={value} onChange={onChange} options={control.options} />
    </div>
  );
}

// ── Read-only lifestyle facts ───────────────────────────────────────────────

export interface LifestyleFacts {
  screen_time_bracket?: string | null;
  sleep_duration_hours?: number | string | null;
  smoking_status?: string | null;
  alcohol_status?: string | null;
}

const SCREEN_LABEL: Record<string, string> = {
  '<2': 'Under 2 hours',
  '2_4': '2 – 4 hours',
  '4_6': '4 – 6 hours',
  '6_8': '6 – 8 hours',
  '8_plus': '8+ hours',
};

const SMOKING_LABEL: Record<string, string> = {
  never: 'Never',
  occasionally: 'Occasionally',
  daily: 'Daily',
  former: 'Former',
};

const ALCOHOL_LABEL: Record<string, string> = {
  never: 'Never',
  occasionally: 'Occasionally',
  weekly: 'Weekly',
  frequently: 'Frequently',
};

/**
 * Screen time, sleep, smoking and alcohol are owned by the Lifestyle
 * Assessment. They are shown here because they belong in the interview
 * conversation, and read-only because a second editable copy is how two
 * answers start to disagree. The link is the way to change them.
 */
export function SourceFactsCard({ clientId, lifestyle, unavailable = false }: {
  clientId: string;
  lifestyle: LifestyleFacts | null;
  /** The read failed — different from "no assessment yet". */
  unavailable?: boolean;
}) {
  const titleId = useId();
  const sleep = lifestyle?.sleep_duration_hours;
  const sleepValue = sleep != null && sleep !== '' && Number.isFinite(Number(sleep))
    ? `${Number(sleep)} h`
    : '';

  const facts = [
    { label: 'Screen time', value: labelOf(SCREEN_LABEL, lifestyle?.screen_time_bracket) },
    { label: 'Sleep', value: sleepValue },
    { label: 'Smoking', value: labelOf(SMOKING_LABEL, lifestyle?.smoking_status) },
    { label: 'Alcohol', value: labelOf(ALCOHOL_LABEL, lifestyle?.alcohol_status) },
  ];

  return (
    <section
      id="section-source"
      aria-labelledby={titleId}
      className="scroll-mt-20 mb-7 border-b pb-7"
      style={{ borderColor: 'var(--border)' }}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
          style={{ background: 'color-mix(in srgb, var(--brand) 10%, transparent)' }}>
          <HeartPulse size={17} style={{ color: 'var(--brand)' }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[12px] font-[700] tracking-[0.03em]" style={{ color: 'var(--warning-text)' }}>
            From the Lifestyle Assessment
          </p>
          <h2 id={titleId} className="mt-0.5 font-display text-[19px] font-[700] leading-tight tracking-[-0.018em]"
            style={{ color: 'var(--text-primary)' }}>
            Lifestyle habits
          </h2>
          <p className="mt-0.5 text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            Read-only here, so one answer has one owner.
          </p>
        </div>
        <Link href={`/pt-os/lifestyle-assessment?client_id=${clientId}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-[720] transition-colors hover:bg-[var(--bg-subtle)]"
          style={{ color: indigo[600] }}>
          <Pencil size={11} aria-hidden /> Edit
        </Link>
      </div>

      <dl className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label} className="rounded-[14px] px-3.5 py-3" style={{ background: 'var(--bg-subtle)' }}>
            <dt className="text-[12px] font-[760] uppercase tracking-[0.10em]" style={{ color: 'var(--text-muted)' }}>
              {fact.label}
            </dt>
            <dd className="mt-0.5 text-[13.5px] font-[700]" style={{ color: fact.value && !unavailable ? 'var(--text-primary)' : 'var(--text-muted)' }}>
              {unavailable ? 'Unavailable' : fact.value || 'Not recorded'}
            </dd>
          </div>
        ))}
      </dl>

      {unavailable ? (
        <p className="mt-3 text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          The Lifestyle Assessment could not be loaded.{' '}
          <Link href={`/pt-os/lifestyle-assessment?client_id=${clientId}`} className="font-[720]" style={{ color: indigo[600] }}>
            Open it
          </Link>{' '}
          to check.
        </p>
      ) : !lifestyle && (
        <p className="mt-3 text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          No Lifestyle Assessment yet.{' '}
          <Link href={`/pt-os/lifestyle-assessment?client_id=${clientId}`} className="font-[720]" style={{ color: indigo[600] }}>
            Record one
          </Link>{' '}
          and these facts will fill in.
        </p>
      )}
    </section>
  );
}

function labelOf(map: Record<string, string> | null, value: string | null | undefined): string {
  if (!value) return '';
  return map?.[value] ?? value;
}
