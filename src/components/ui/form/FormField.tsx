'use client';

/**
 * The layer underneath the app's eighteen input components.
 *
 * FormField is not a control. It owns the id, the label, the description, the
 * error and the ARIA wiring between them, and it wraps whatever control the
 * caller provides — an input, a select, a date picker, a file button, a
 * third-party combobox. That is the whole reason it exists: the app already had
 * eighteen components that render a control, and seventeen of them skipped the
 * wiring. aria-describedby appeared in exactly one component in the codebase.
 * So did aria-invalid.
 *
 * The wiring reaches the control through context rather than through the caller
 * repeating it, which turns three recurring failures into impossibilities:
 *
 *   · a description that is rendered but never announced, because the call site
 *     forgot aria-describedby;
 *   · an aria-describedby pointing at an id that does not exist, because the
 *     two ends were written in different places;
 *   · a control with two accessible names, because someone added an aria-label
 *     to a field that already had a <label>.
 *
 * See FORM-SYSTEM.md for the audit this came out of, and for what it
 * deliberately does not do — it does not replace FloatInput, it does not own
 * validation, and it does not force checkboxes into a label-above-control
 * shape.
 */

import { createContext, useContext, useId } from 'react';
import { cn } from '../cn';

export interface FieldWiring {
  /** The control's id. The label's htmlFor points here. */
  id: string;
  /** Space-separated ids of the description and/or error, or undefined. */
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
  disabled: boolean;
  readOnly: boolean;
}

const FieldContext = createContext<FieldWiring | null>(null);

/**
 * The wiring for the enclosing FormField.
 *
 * Returns null outside one, so a control can be used standalone — several
 * places need a bare input with its own label, and throwing there would make
 * the control less reusable than the raw element it wraps.
 */
export function useFieldWiring(): FieldWiring | null {
  return useContext(FieldContext);
}

export interface FormFieldProps {
  label: string;
  children: React.ReactNode;
  /** Helper text under the control. Announced via aria-describedby. */
  description?: string;
  /** When set, the field is invalid: this is announced and replaces the description. */
  error?: string;
  required?: boolean;
  /** Tags the field as optional when it is not required. */
  optional?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /**
   * Keep the message row's height even when there is no message, so an error
   * appearing does not push everything below it down. Worth it on forms that
   * validate as you type; wasteful on forms that cannot error.
   */
  reserveMessageSpace?: boolean;
  /** Hides the label visually but keeps it for assistive tech. Search fields. */
  labelHidden?: boolean;
  /** Rendered at the right end of the label row — a character count, an optional marker. */
  labelAside?: React.ReactNode;
  /**
   * The label's typographic weight.
   *
   * `compact` is the tiny uppercase caption used inside dense list rows —
   * a certification card, an education entry, a builder step. It was
   * hand-written in nineteen files as `text-[12px] font-[700] uppercase
   * tracking-wide`, each copy carrying its own `<span>` and therefore no
   * `htmlFor`, no `aria-describedby` and nowhere to put an error. It is a
   * label style, not a different kind of field, so it belongs here rather
   * than in a fourth local component.
   */
  density?: 'default' | 'compact';
  /** Extra classes for the label only — a surface's caption treatment. */
  labelClassName?: string;
  className?: string;
  /** Escape hatch for a caller that must control the id (a deep-link anchor). */
  id?: string;
}

/**
 * The wiring rules, without the chrome presentation.
 *
 * Split out so a SECOND surface can share the contract instead of copying it.
 * The public signed-out pages have their own design language — soft-UI, always
 * light, its own token file — and rendering the chrome controls there would put
 * theme-aware inputs on a page that is hard-coded light, so a dark-mode user
 * would get dark boxes inside a light card. That is a real reason for a second
 * SURFACE; it is not a reason for a second set of ARIA rules, which is where
 * the seventeen-components-and-one-aria-describedby problem came from in the
 * first place.
 *
 * So the id, the id derivation, the error-replaces-description rule and the
 * `fieldControlProps` contract live here and are used by both. See
 * `components/landing/SoftField.tsx` for the other caller.
 */
export function useFieldWiringState(opts: {
  error?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  id?: string;
  description?: string;
}): { wiring: FieldWiring; descriptionId: string; errorId: string } {
  const generated = useId();
  const id = opts.id ?? generated;
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;

  // The error replaces the description rather than joining it. Both at once
  // means the screen reader reads the hint before the thing that went wrong,
  // which is the wrong order when something has gone wrong.
  const describedBy = opts.error ? errorId : opts.description ? descriptionId : undefined;

  return {
    wiring: {
      id,
      describedBy,
      invalid: !!opts.error,
      required: !!opts.required,
      disabled: !!opts.disabled,
      readOnly: !!opts.readOnly,
    },
    descriptionId,
    errorId,
  };
}

/** Provide a wiring object to controls below. For surfaces other than this one. */
export function FieldWiringProvider({
  value, children,
}: { value: FieldWiring; children: React.ReactNode }) {
  return <FieldContext.Provider value={value}>{children}</FieldContext.Provider>;
}

export function FormField({
  label,
  children,
  description,
  error,
  required = false,
  optional = false,
  disabled = false,
  readOnly = false,
  reserveMessageSpace = false,
  labelHidden = false,
  labelAside,
  density = 'default',
  labelClassName,
  className,
  id: idOverride,
}: FormFieldProps) {
  const { wiring, descriptionId, errorId } = useFieldWiringState({
    error, required, disabled, readOnly, id: idOverride, description,
  });
  const { id } = wiring;
  const compact = density === 'compact';

  return (
    <FieldContext.Provider value={wiring}>
      <div className={cn('min-w-0', className)}>
        <div className={cn(
          'flex items-baseline justify-between gap-2',
          labelHidden && 'sr-only',
        )}>
          {/* The asterisk is a SIBLING of the label, not a child of it.
              Inside, it becomes part of the label's text: the accname spec
              skips aria-hidden subtrees so a real screen reader still says
              "Trainer", but the visible name and the accessible name then
              differ, which is the thing WCAG 2.5.3 is about — and any tool
              that reads the label's text content (including this repo's tests)
              sees "Trainer *". Outside, the two are identical by
              construction. */}
          <span className="flex items-baseline gap-0.5">
            <label
              htmlFor={id}
              className={cn(
                compact
                  ? 'text-[12px] font-[700] uppercase tracking-wide leading-none'
                  : 'text-[12px] font-[650] leading-none',
                labelClassName,
              )}
              style={{
                // Muted, not disabled-grey: a disabled field still has to be
                // readable, and the control's own surface says it is inactive.
                color: disabled
                  ? 'var(--text-muted)'
                  : compact ? 'var(--text-muted)' : 'var(--field-label)',
              }}
            >
              {label}
            </label>
            {required && (
              // aria-hidden because `required` on the control already carries
              // this to assistive tech; announcing "star" as well is noise.
              <span aria-hidden
                className={compact ? 'text-[12px] font-[700] leading-none' : 'text-[12px] font-[650] leading-none'}
                style={{ color: 'var(--danger-text)' }}>*</span>
            )}
          </span>
          {optional && !required && (
            <span className="text-[12px] font-[560]" style={{ color: 'var(--text-muted)' }}>Optional</span>
          )}
          {labelAside}
        </div>

        <div className={labelHidden ? undefined : compact ? 'mt-1' : 'mt-1.5'}>{children}</div>

        {/* One row, one purpose. The error takes it when there is an error. */}
        {(error || description || reserveMessageSpace) && (
          <div className={cn('mt-1.5 text-[12px] leading-[1.35]', reserveMessageSpace && 'min-h-[16px]')}>
            {error ? (
              // Not role="alert": on a form that validates on blur, several of
              // these can appear at once and each would interrupt the previous
              // announcement. aria-describedby already reads the message when
              // focus reaches the field, and aria-invalid says that it is one.
              <p id={errorId} style={{ color: 'var(--danger-text)' }}>{error}</p>
            ) : description ? (
              <p id={descriptionId} style={{ color: 'var(--text-muted)' }}>{description}</p>
            ) : null}
          </div>
        )}
      </div>
    </FieldContext.Provider>
  );
}

/**
 * The props a native control needs to join the enclosing field.
 *
 * Spread onto the control. Returns nothing outside a FormField, so a control
 * carrying its own label is unaffected.
 */
export function fieldControlProps(w: FieldWiring | null) {
  if (!w) return {};
  return {
    id: w.id,
    'aria-describedby': w.describedBy,
    // Only when true. aria-invalid="false" is valid but noisy in the tree, and
    // it is the presence of the attribute that most tooling keys on.
    ...(w.invalid ? { 'aria-invalid': true as const } : {}),
    ...(w.required ? { required: true } : {}),
    ...(w.disabled ? { disabled: true } : {}),
    ...(w.readOnly ? { readOnly: true } : {}),
  };
}

export default FormField;
