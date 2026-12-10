'use client';

/**
 * The three native controls, wired to the enclosing FormField.
 *
 * Thin on purpose. Each is the native element plus the field's id and ARIA,
 * plus one shared set of surface styles so a text input, a select and a
 * textarea on the same form are the same object. Anything a native input can do
 * — inputMode, autoComplete, min/max, step, pattern — passes straight through,
 * because a wrapper that swallows those is worse than no wrapper.
 *
 * What they deliberately do NOT do:
 *
 *   · No outline: none. The app has a global :focus-visible ring, and an inline
 *     outline suppression is the one thing that beats it — 56 of them were
 *     removed last phase precisely so these could inherit it.
 *   · No aria-label. The FormField's <label> is the name; adding one here would
 *     give every control two.
 *   · No height below 44px. globals.css sets html{font-size:14px}, so padding
 *     alone lands under what a thumb needs — the height is explicit.
 */

import { createContext, forwardRef, useContext } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '../cn';
import {
  FormField, fieldControlProps, useFieldWiring,
  type FormFieldProps, type FieldWiring,
} from './FormField';

/**
 * Which surface the controls below are sitting ON.
 *
 * `default` assumes the field is on a card: the control fills with
 * `--field-bg`, the brand's palest step. That is the right answer everywhere
 * the app puts a form directly on a panel.
 *
 * It is the wrong answer inside a LIST ROW, and the app is full of them — a
 * certification card, an education entry, an achievement, a previous gym, a
 * builder step. Those rows are themselves `--bg-subtle`, so a subtle control
 * on a subtle row is invisible. Every one of those places had independently
 * hand-rolled an input with `background: var(--bg-card)` and no label wiring,
 * which is how nineteen files ended up outside the field contract for what is,
 * in the end, one background colour.
 *
 * So the surface is a property of the REGION, declared once by the row, rather
 * than a prop repeated on every field inside it.
 */
export type ControlSurface = 'default' | 'nested' | 'soft';

const SurfaceContext = createContext<ControlSurface>('default');

export function useControlSurface(): ControlSurface {
  return useContext(SurfaceContext);
}

/** Declares the surface for every control rendered below. */
export function FieldSurface({
  surface, children,
}: { surface: ControlSurface; children: React.ReactNode }) {
  return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}

/** The one surface every control in the system shares. */
export function controlClassName(
  w: FieldWiring | null,
  extra?: string,
  surface: ControlSurface = 'default',
) {
  return cn(
    'w-full min-w-0 rounded-[var(--radius-sm)] px-3.5 text-[13px] font-[500]',
    // `min-w-0` matters: a date/select keeps the browser's intrinsic width,
    // and without it the control overflows its card on a phone (the whole
    // page then looks wider than the screen).
    'transition-[border-color,background-color] duration-150',
    'motion-reduce:transition-none',
    'placeholder:text-[var(--text-muted)]',
    w?.disabled && 'cursor-not-allowed',
    surface === 'soft' && 'control-soft',
    surface !== 'soft' && 'field-control',
    extra,
  );
}

export function controlStyle(
  w: FieldWiring | null,
  surface: ControlSurface = 'default',
): React.CSSProperties {
  const nested = surface === 'nested';
  // Soft fields are drawn by `.control-soft` in globals.css: a filled,
  // borderless 48px control whose focus state (white fill, accent border,
  // 4px ring) cannot be expressed in an inline style.
  if (surface === 'soft') {
    return { color: w?.disabled || w?.readOnly ? 'var(--text-muted)' : 'var(--text-primary)' };
  }
  const inactive = w?.disabled || w?.readOnly;
  return {
    minHeight: 44,
    // The fill is a custom property because globals.css changes it on focus;
    // an inline background would beat that rule.
    ['--field-surface' as string]: inactive
      ? (nested ? 'var(--bg-subtle)' : 'var(--bg-base)')
      : nested ? 'var(--bg-card)' : 'var(--field-bg)',
    color: inactive ? 'var(--text-muted)' : 'var(--text-primary)',
  } as React.CSSProperties;
}

type NativeInput = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'aria-describedby'>;
type NativeArea = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'aria-describedby'>;
type NativeSelect = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'aria-describedby'>;

/**
 * `type="number"` is neutralised here rather than trusted to call sites.
 *
 * A scroll wheel over a FOCUSED number input silently changes its value. The
 * weekly check-in used `type="number"` for a client's weight, with a comment
 * explaining that the type gave numeric behaviour and `inputMode` gave the
 * keypad — but `inputMode` alone gives the keypad, and the type was
 * contributing only the hazard.
 *
 * Neutralising it in the control means no future caller can reintroduce it:
 * the design system cannot emit the defect even when asked to. `min`, `max`
 * and `step` still pass through untouched — they remain meaningful to a
 * schema and to assistive tech, and `NumberField` sets them for exactly that
 * reason.
 */
export const TextInput = forwardRef<HTMLInputElement, NativeInput>(
  function TextInput({ className, style, type, inputMode, ...rest }, ref) {
    const w = useFieldWiring();
    const surface = useControlSurface();
    const numeric = type === 'number';
    return (
      <input
        ref={ref}
        {...fieldControlProps(w)}
        {...rest}
        type={numeric ? 'text' : type}
        // A caller's explicit inputMode wins; a bare type="number" infers
        // `decimal`, because a weight that cannot take 72.5 is worse than a
        // rep count showing a pointless decimal point.
        inputMode={inputMode ?? (numeric ? 'decimal' : undefined)}
        className={controlClassName(w, className, surface)}
        style={{ ...controlStyle(w, surface), ...style }}
      />
    );
  },
);

export const TextArea = forwardRef<HTMLTextAreaElement, NativeArea>(
  function TextArea({ className, style, rows = 3, ...rest }, ref) {
    const w = useFieldWiring();
    const surface = useControlSurface();
    return (
      <textarea
        ref={ref}
        rows={rows}
        {...fieldControlProps(w)}
        {...rest}
        className={controlClassName(w, cn('resize-y py-2.5 leading-[1.5]', className), surface)}
        style={{ ...controlStyle(w, surface), ...style }}
      />
    );
  },
);

export const SelectInput = forwardRef<HTMLSelectElement, NativeSelect>(
  function SelectInput({ className, style, children, ...rest }, ref) {
    const w = useFieldWiring();
    const surface = useControlSurface();
    return (
      // The chevron is a sibling, not a background-image, so it takes its
      // colour from the same token as the text and follows the theme.
      <span className="relative block">
        <select
          ref={ref}
          {...fieldControlProps(w)}
          {...rest}
          className={controlClassName(w, cn('appearance-none pr-9', className), surface)}
          style={{ ...controlStyle(w, surface), ...style }}
        >
          {children}
        </select>
        <ChevronDown
          size={14} aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
          style={{ color: w?.disabled ? 'var(--text-disabled)' : 'var(--field-icon)' }}
        />
      </span>
    );
  },
);

export interface SearchFieldProps extends NativeInput {
  /** The accessible name. Visually hidden, because the magnifier is the cue. */
  label: string;
  className?: string;
  fieldClassName?: string;
}

/**
 * Search, filter and command inputs.
 *
 * The magnifier is the visible cue; the name lives in a real, associated,
 * visually hidden `<label>`, so it survives typing. No placeholder is
 * rendered: the label names the control and the empty box stays empty.
 *
 * type="search" so mobile keyboards offer a search key and the control gets the
 * right role.
 */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(
  function SearchField({ label, className, fieldClassName, style, ...rest }, ref) {
    return (
      <FormField label={label} labelHidden className={fieldClassName}>
        <SearchControl
          ref={ref}
          className={className}
          style={style}
          {...rest}
        />
      </FormField>
    );
  },
);

const SearchControl = forwardRef<HTMLInputElement, NativeInput>(
  function SearchControl({ className, style, ...rest }, ref) {
    const w = useFieldWiring();
    const surface = useControlSurface();
    return (
      <span className="relative block">
        <Search
          size={14} aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
          style={{ color: 'var(--field-icon)' }}
        />
        <input
          ref={ref}
          type="search"
          {...fieldControlProps(w)}
          {...rest}
          className={controlClassName(w, cn('pl-9', className), surface)}
          style={{ ...controlStyle(w, surface), ...style }}
        />
      </span>
    );
  },
);

/** FormField + TextInput, for the common case of a plain labelled text field. */
export function TextFieldRow({
  label, description, error, required, disabled, readOnly,
  reserveMessageSpace, labelAside, className, ...input
}: Pick<FormFieldProps,
  'label' | 'description' | 'error' | 'required' | 'disabled' | 'readOnly'
  | 'reserveMessageSpace' | 'labelAside' | 'className'> & NativeInput) {
  return (
    <FormField
      label={label} description={description} error={error} required={required}
      disabled={disabled} readOnly={readOnly} reserveMessageSpace={reserveMessageSpace}
      labelAside={labelAside} className={className}
    >
      <TextInput {...input} />
    </FormField>
  );
}
