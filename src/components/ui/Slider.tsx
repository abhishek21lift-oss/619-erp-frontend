'use client';

import { useId } from 'react';

interface SliderProps {
  /**
   * The visible caption. Pass '' when the call site draws its own caption row —
   * several assessment steps do, because they put a face, an emoji or a status
   * dot beside it — and then `ariaLabel` is required, because a range input
   * showing nothing but a number is unusable without a name.
   */
  label: string;
  /**
   * The accessible name when `label` is ''. Should be the text of whatever
   * caption the call site draws, so the visible and accessible names match.
   */
  ariaLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  /** Formats the value bubble, e.g. (v) => `${v}%`. Defaults to the raw number. */
  formatValue?: (v: number) => string;
  /** Optional labels rendered under the track ends (and center, if 3 given). */
  scaleLabels?: string[];
  /**
   * Nothing chosen yet. The thumb still sits at `value` (a range input must
   * sit somewhere), but the bubble says "Not set" and the track is empty, so
   * a default position no longer reads as an answer. The first touch — even
   * a tap on the thumb where it stands — sets it.
   */
  unset?: boolean;
}

/** Thin wrapper around the native range input — the app's one existing slider
 *  (PhotoCropModal's zoom control) uses the same `accent-[var(--amber-500)]` convention.
 *
 *  Not built on FormField: a range reads as caption-then-track with the live
 *  value beside the caption, and forcing it into the text-field shape is the
 *  mistake FORM-SYSTEM.md warns about. It follows the rule the system exists
 *  to enforce — a real <label>, associated, that does not disappear — without
 *  borrowing the layout. */
export function Slider({
  label, ariaLabel, value, min, max, step = 1, onChange, formatValue, scaleLabels, unset = false,
}: SliderProps) {
  const id = useId();
  const pct = unset ? 0 : ((value - min) / (max - min)) * 100;
  return (
    <div>
      {label && (
        <div className="mb-2 flex items-center justify-between">
          {/* <label> rather than the <p> this used to be. Both are flex
              children, so both are blockified and nothing moves — but only one
              of them names the control. */}
          <label htmlFor={id} className="text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'rgb(var(--rgb-gray-400))' }}>{label}</label>
          <span className="rounded-full px-2.5 py-1 text-[12px] font-[800]"
            style={unset ? { background: 'var(--bg-subtle)', color: 'var(--text-muted)' } : { background: 'rgb(var(--rgb-amber-500) / 0.12)', color: 'var(--amber-600)' }}>
            {unset ? 'Not set' : formatValue ? formatValue(value) : value}
          </span>
        </div>
      )}
      <input
        id={id}
        // aria-label only where there is no visible label to associate. Four
        // call sites passed label="" and so carried aria-label="", which is no
        // accessible name at all.
        {...(label ? {} : { 'aria-label': ariaLabel })}
        type="range" min={min} max={max} step={step} value={value}
        {...(unset ? { 'aria-valuetext': 'Not set' } : {})}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={() => { if (unset) onChange(value); }}
        onKeyUp={() => { if (unset) onChange(value); }}
        className="w-full accent-[var(--amber-500)]"
        style={{ background: `linear-gradient(90deg, var(--amber-500) ${pct}%, var(--border) ${pct}%)`, height: 6, borderRadius: 999, appearance: 'none', opacity: unset ? 0.65 : 1 }}
      />
      {scaleLabels && scaleLabels.length > 0 && (
        <div className="mt-1.5 flex justify-between text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>
          {scaleLabels.map((l, i) => <span key={i}>{l}</span>)}
        </div>
      )}
    </div>
  );
}
