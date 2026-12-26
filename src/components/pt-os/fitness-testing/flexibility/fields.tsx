'use client';

// The compact field shapes every flexibility screen uses, so the five tests
// stay one form language. No `type="number"` anywhere: numeric text goes
// through clampNumericText, same as the shared FloatInput.

import { useId, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CircleDashed } from 'lucide-react';
import { SelectInput, TextInput } from '@/components/ui';
import FloatInput, { clampNumericText } from '@/components/ui/FloatInput';
import { cn } from '@/components/ui/cn';
import { flexibilityResultTones, flexibilityShadows } from '../fitnessTheme';

/* ── Layout ──────────────────────────────────────────────────────────────── */

export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-2.5">
      <span className="min-w-0 text-[13px] font-[600] leading-[1.3]" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </span>
      {children}
    </div>
  );
}

export function SidesGrid({ children }: { children: ReactNode }) {
  return (
    <div
      className="grid gap-3"
      style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' }}
    >
      {children}
    </div>
  );
}

export function SideCard({
  side, label, children,
}: {
  side: 'left' | 'right';
  label?: string;
  children: ReactNode;
}) {
  const Icon = side === 'left' ? ArrowLeft : ArrowRight;
  return (
    <div
      className="relative overflow-hidden rounded-[18px] border bg-[var(--bg-card)] px-4 pb-4 pt-4"
      style={{ borderColor: 'var(--flex-line, var(--border))', boxShadow: flexibilityShadows.card }}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: 'linear-gradient(90deg, var(--flex-b, var(--brand)), var(--flex-a, var(--brand)))' }}
      />
      <span
        className="mb-3 mt-0.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-[800] uppercase tracking-[0.06em]"
        style={{ background: 'var(--flex-s2, var(--bg-subtle))', color: 'var(--flex-ink, var(--brand))' }}
      >
        <Icon size={12} aria-hidden />
        {label ?? (side === 'left' ? 'Left leg' : 'Right leg')}
      </span>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

/* ── Segmented Yes / No ──────────────────────────────────────────────────── */

export function Segmented({ ariaLabel, children }: { ariaLabel: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-[12px] border p-0.5"
      style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)' }}
    >
      {children}
    </div>
  );
}

export function SegChoice({
  selected, onClick, title, children,
}: {
  selected: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      title={title}
      onClick={onClick}
      className={cn(
        'min-w-[46px] rounded-[8px] px-2.5 text-[12px] font-[750] transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1',
      )}
      style={{
        minHeight: 44,
        background: selected
          ? 'linear-gradient(140deg, var(--flex-a, var(--brand)), var(--flex-ink, var(--brand)))'
          : 'transparent',
        boxShadow: selected ? '0 5px 10px -6px var(--flex-a, var(--brand))' : undefined,
        color: selected ? 'white' : 'var(--text-muted)',
      }}
    >
      {children}
    </button>
  );
}

/**
 * A tri-state Yes/No pair. Tapping the selected chip again clears the answer,
 * which is the only way back to "not answered" after a misclick.
 */
export function YesNoChips({ label, ariaLabel, value, onChange }: {
  label: string;
  ariaLabel?: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
}) {
  const chip = (v: boolean, text: string) => {
    const selected = value === v;
    return (
      <SegChoice
        key={text}
        selected={selected}
        title={selected ? 'Tap again to clear' : undefined}
        onClick={() => onChange(selected ? null : v)}
      >
        {text}
      </SegChoice>
    );
  };
  return (
    <FieldRow label={label}>
      <Segmented ariaLabel={ariaLabel ?? label}>
        {chip(true, 'Yes')}
        {chip(false, 'No')}
      </Segmented>
    </FieldRow>
  );
}

/* ── Select ──────────────────────────────────────────────────────────────── */

export function EnumSelect<T extends string>({ label, ariaLabel, value, options, onChange, optionLabel, wide }: {
  label: string;
  ariaLabel?: string;
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  optionLabel?: (v: T) => string;
  wide?: boolean;
}) {
  return (
    <FieldRow label={label}>
      <div className={cn('shrink-0', wide ? 'w-[192px]' : 'w-[146px]')}>
        <SelectInput
          aria-label={ariaLabel ?? label}
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className="px-2.5 pr-8 text-[13px] font-[600]"
        >
          {options.map((o) => <option key={o} value={o}>{optionLabel ? optionLabel(o) : o}</option>)}
        </SelectInput>
      </div>
    </FieldRow>
  );
}

/* ── Measured number ─────────────────────────────────────────────────────── */

export function MeasurementInput({
  ariaLabel, value, onChange, suffix, min, max, className,
}: {
  ariaLabel: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  min?: number;
  max?: number;
  className?: string;
}) {
  const errorId = useId();
  const num = value.trim() === '' ? null : Number(value);
  const outOfRange = num != null && Number.isFinite(num)
    && ((min != null && num < min) || (max != null && num > max));
  const unit = suffix === '°' ? '°' : suffix ? ` ${suffix}` : '';
  const error = outOfRange ? `Expected ${min}–${max}${unit}.` : undefined;
  return (
    <div className={cn('w-[122px] shrink-0', className)}>
      <div className="relative">
        <TextInput
          aria-label={ariaLabel}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(clampNumericText(e.target.value, 'decimal'))}
          placeholder="—"
          aria-invalid={outOfRange || undefined}
          aria-describedby={error ? errorId : undefined}
          className="pl-3 pr-8 text-[13px] font-[650]"
        />
        {suffix && (
          <span
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-[700]"
            style={{ color: 'var(--text-muted)' }}
          >
            {suffix}
          </span>
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-right text-[12px] font-[600]" style={{ color: 'var(--danger-text)' }}>
          {error}
        </p>
      )}
    </div>
  );
}

export function Measurement({ label, ariaLabel, ...rest }: {
  label: string;
  ariaLabel?: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  min?: number;
  max?: number;
}) {
  return (
    <FieldRow label={label}>
      <MeasurementInput ariaLabel={ariaLabel ?? label} {...rest} />
    </FieldRow>
  );
}

/* ── Result strip ────────────────────────────────────────────────────────── */

export type ResultTone = 'ok' | 'watch' | 'info';
export type ResultItemTone = 'ok' | 'watch' | 'neutral';

export interface ResultItem {
  side: string;
  verdict: string;
  tone?: ResultItemTone;
}

const ITEM_COLOR: Record<ResultItemTone, string> = {
  ok: 'var(--success-text)',
  watch: 'var(--warning-text)',
  neutral: 'var(--text-secondary)',
};

/**
 * The live Result card. Its values are always `deriveFlexibility` on the
 * current form state, so the trainer reads what the server will store.
 */
export function ResultStrip({
  tone, items, refPill, unavailable, children,
}: {
  tone: ResultTone;
  items?: ResultItem[];
  refPill?: string;
  unavailable?: boolean;
  children?: ReactNode;
}) {
  const s = flexibilityResultTones[tone];
  const Icon = tone === 'watch' ? AlertTriangle : tone === 'ok' ? Check : CircleDashed;
  return (
    <div
      className="flex items-center gap-3 rounded-[18px] border px-3.5 py-3"
      style={{ background: s.bg, borderColor: s.border }}
    >
      <span
        className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-[12px]', tone !== 'info' && 'text-white')}
        style={{
          background: s.icon,
          boxShadow: s.iconShadow,
          color: tone === 'info' ? 'var(--text-muted)' : undefined,
        }}
      >
        <Icon size={18} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block text-[12px] font-[800] uppercase tracking-[0.1em]" style={{ color: 'var(--text-muted)' }}>
          Result
        </span>
        {unavailable ? (
          <p className="mt-1 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            Marked as unable to complete — no interpretation is derived for this test.
          </p>
        ) : (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            {items?.map((r) => (
              <span
                key={`${r.side}-${r.verdict}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-card)] px-2.5 py-1 text-[12.5px] font-[700]"
                style={{ boxShadow: 'var(--shadow-xs)' }}
              >
                <span className="font-[600]" style={{ color: 'var(--text-muted)' }}>{r.side}</span>
                <strong className="font-[700]" style={{ color: ITEM_COLOR[r.tone ?? 'neutral'] }}>{r.verdict}</strong>
              </span>
            ))}
            {refPill && (
              <span
                className="inline-flex items-center rounded-full bg-[var(--bg-card)] px-2.5 py-1 text-[12px] font-[600]"
                style={{ color: 'var(--text-muted)' }}
              >
                {refPill}
              </span>
            )}
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Notes ───────────────────────────────────────────────────────────────── */

export function NotesField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <FloatInput
      label="Notes (optional)"
      multiline
      autoGrow
      maxLength={2000}
      value={value}
      onChange={onChange}
    />
  );
}
