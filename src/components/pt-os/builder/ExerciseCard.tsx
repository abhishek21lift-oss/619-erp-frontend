'use client';

// One planned exercise, as an independently editable card.
//
// The design brief: building a programme should feel like arranging a playlist,
// not filling a spreadsheet. That means every parameter is edited in place —
// no modal, no separate page, no save button per field. The card owns its own
// draft state and reports changes upward; persistence is the parent's problem.
//
// ── Why this is not src/components/fitness/ExerciseCard.tsx ────────────────
//
// That one already exists and renders an exercise to the CLIENT: a demo, a
// description, what to do. This one is the TRAINER's authoring surface for a
// row of workout_exercises. They share a name and nothing else — same word,
// two audiences — so this lives under builder/ rather than replacing it.
//
// ── Editing model ─────────────────────────────────────────────────────────
//
// Local draft state, committed on blur, not on every keystroke. A per-keystroke
// commit would fire a PATCH per character, and — worse — the parent's optimistic
// update would race the response and fight the cursor. Blur is also when a
// trainer has actually finished thinking about a number.
//
// `Escape` reverts the field to its last committed value, which is the only
// undo a card this small needs.

import { useEffect, useRef, useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import {
  GripVertical, Copy, Trash2, ChevronDown, StickyNote, PlayCircle, TrendingUp,
} from 'lucide-react';
import type { ProgressionPreview, WorkoutPlanExercise, WorkoutExerciseInput } from '@/lib/api';
import {
  TRACKING_MODE_LABEL, allowedModes, effectiveMode, trackingKind,
  type TrackingKind, type TrackingMode,
} from '@/lib/training-tracking';
import {
  CARDIO_PLAN_DRAFT_EVENT, CARDIO_PROGRAM_TYPES, clearCardioPlanDraft,
  getK11IntensityBand, getProgressionPhase, readCardioPlanDraft, type CardioPlanDraft,
} from '@/lib/cardio-calculations';
import { FormField, SelectInput, TextArea, TextInput } from '@/components/ui/form';

/** Muscle-group hues. Fixed per group so a group keeps its colour everywhere. */
const GROUP_TONE: Record<string, string> = {
  chest: 'var(--red-600)', back: 'var(--brand)', legs: 'var(--brand)', shoulders: 'var(--amber-500)',
  arms: 'var(--brand-lo)', core: 'var(--amber-600)', cardio: 'var(--emerald-600)', 'full body': 'var(--gray-500)',
};
const toneFor = (group?: string | null) =>
  GROUP_TONE[(group || '').toLowerCase()] ?? 'var(--brand)';

type FieldSpec = {
  key: keyof WorkoutExerciseInput;
  label: string;
  /** `decimal` keeps the numeric keypad but allows 62.5 and 8.5. */
  mode?: 'numeric' | 'decimal' | 'text';
  suffix?: string;
  /** Shown in the collapsed summary row. */
  primary?: boolean;
};

/**
 * A time/distance target. These live in `config` (migration 136 reserved it
 * for timed sets) rather than in columns, so they are read and written through
 * the JSON object instead of a top-level key.
 */
type ConfigSpec = {
  configKey: 'duration_seconds' | 'distance' | 'target_heart_rate';
  label: string;
  suffix: string;
  /** Shown in minutes, stored in seconds. */
  minutes?: boolean;
  /** Stored alongside a distance so a number is never unitless. */
  distanceUnit?: 'm' | 'km';
  /** Reject zero for values where zero is not a real prescription. */
  min?: number;
  /** Heart rate is a whole number of beats per minute. */
  integer?: boolean;
};

type AnySpec = FieldSpec | ConfigSpec;
const isConfigSpec = (f: AnySpec): f is ConfigSpec => 'configKey' in f;

const SETS: FieldSpec = { key: 'sets', label: 'Sets', mode: 'numeric', primary: true };
const REPS: FieldSpec = { key: 'reps', label: 'Reps', mode: 'numeric', primary: true };
const REST: FieldSpec = { key: 'rest_seconds', label: 'Rest', mode: 'numeric', suffix: 's', primary: true };
const load = (label: string): FieldSpec => ({ key: 'target_weight', label, mode: 'decimal', suffix: 'kg', primary: true });

// Order is the visual hierarchy from the brief: the four a trainer sets on
// every exercise first, then the intensity detail behind a disclosure. WHICH
// four depends on how the exercise is measured — a plank prescribed as
// "3 × 12 reps" or a treadmill run as "3 × 12 @ kg" is the bug the tracking
// modes exist to remove (see lib/training-tracking).
const PRIMARY: Record<TrackingKind, AnySpec[]> = {
  load_reps: [SETS, REPS, load('Weight'), REST],
  reps:      [SETS, REPS, load('+ Load'), REST],
  hold:      [SETS, { configKey: 'duration_seconds', label: 'Hold', suffix: 's' }, load('+ Load'), REST],
  carry:     [SETS, { configKey: 'distance', label: 'Distance', suffix: 'm', distanceUnit: 'm' }, load('Load'), REST],
  cardio:    [
    { configKey: 'duration_seconds', label: 'Time', suffix: 'min', minutes: true },
    { configKey: 'distance', label: 'Distance', suffix: 'km', distanceUnit: 'km' },
    { key: 'rpe', label: 'RPE', mode: 'decimal' },
    { ...SETS, label: 'Rounds' },
  ],
};
const ADVANCED_ALL: FieldSpec[] = [
  { key: 'tempo',       label: 'Tempo',    mode: 'text' },
  { key: 'rpe',         label: 'RPE',      mode: 'decimal' },
  // `rpe` is the 1-10 scale; `rir` is the coach's own scale. Both are kept
  // because collapsing them lost which one the programme actually asked for.
  { key: 'rir',         label: 'RIR',      mode: 'decimal' },
  { key: 'warmup_sets', label: 'Warm-up sets', mode: 'numeric' },
  // The card has always RENDERED a "Superset A" badge and never had a way to
  // create one: the column existed, the badge existed, and the only route to a
  // value was the whole-plan PUT, which the builder does not use. A free-text
  // letter rather than a picker — exercises sharing a value are performed
  // together, and "A"/"B" is what a coach writes on the sheet.
  { key: 'superset_group', label: 'Superset', mode: 'text' },
];

/**
 * Intensity detail per kind. Tempo and drop sets describe a rep, so they mean
 * nothing on a hold, a carry or a run; RPE is already a primary field for
 * cardio. Target HR is config-held because the canonical workout_exercises
 * table has no heart-rate column (the column of that name was retired with the
 * training-domain tables in migration 195).
 */
function advancedFor(kind: TrackingKind): AnySpec[] {
  if (kind === 'cardio') {
    return [
      { configKey: 'target_heart_rate', label: 'Target HR', suffix: 'bpm', min: 1, integer: true },
      ...ADVANCED_ALL.filter((f) => f.key === 'warmup_sets' || f.key === 'superset_group'),
    ];
  }
  if (kind === 'hold' || kind === 'carry') return ADVANCED_ALL.filter((f) => f.key !== 'tempo');
  return ADVANCED_ALL;
}

export interface ExerciseCardProps {
  exercise: WorkoutPlanExercise;
  /** Called with only the fields that changed. Required unless `readOnly`. */
  onChange?: (patch: WorkoutExerciseInput) => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  /** Rendered by the parent's drag container; the handle wires into it. */
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
  /** Suppresses the entry animation while a drag is settling. */
  isDragging?: boolean;
  /**
   * Where the plan's progression rule lands for THIS exercise.
   *
   * A rule is abstract until you see the number it produces: "+2.5 kg a week"
   * on a 60 kg squat is 87.5 kg by week 12, which a trainer may well decide is
   * too much — and that is much cheaper to learn here than in week 9.
   */
  preview?: ProgressionPreview;
  /**
   * A generated week. Every input becomes text, and the actions disappear.
   *
   * Not `disabled` inputs: a greyed-out field reads as "broken, try again",
   * and a derived week is not broken — it is a correct prescription that
   * simply is not written here. Week 1 is where it is written.
   */
  readOnly?: boolean;
}

export default function ExerciseCard({
  exercise, onChange, onDuplicate, onDelete, dragHandleProps, isDragging, preview, readOnly,
}: ExerciseCardProps) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const tone = toneFor(exercise.muscle_group);
  const demo = exercise.video_url || exercise.gif_url;
  const commit = onChange ?? (() => {});
  const mode = effectiveMode(exercise);
  const kind = trackingKind(mode, exercise.exercise_type);
  const primary = PRIMARY[kind];
  // A K11 prescription already carries an authoritative min/max band. A
  // second editable single target would fall out of step with it, so the
  // stored single value is only editable when no calculated band exists.
  const hasCardioBand = kind === 'cardio'
    && (exercise.config as Record<string, unknown> | null | undefined)?.cardio_source === 'k11';
  const advanced = advancedFor(kind).filter((f) => !(
    hasCardioBand && isConfigSpec(f) && f.configKey === 'target_heart_rate'
  ));
  const repBased = kind === 'load_reps' || kind === 'reps';

  return (
    <m.div
      layout
      initial={reduce || isDragging ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: reduce ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
      // A row, not a card.
      //
      // Every exercise used to sit in its own filled, bordered, shadowed box,
      // inside a page that is itself a column of boxes — and each box then
      // held four more around its numbers. Boxes inside boxes is what a
      // spreadsheet looks like, which is the thing this builder exists to
      // stop being. The hairline between rows does the whole job of saying
      // where one exercise ends.
      //
      // Dragging is the exception: a row being carried has to lift off the
      // page, so it takes a surface and a shadow for exactly as long as it is
      // in the air.
      className={isDragging ? 'rounded-[20px] p-4' : 'py-4'}
      style={{
        background: isDragging ? 'var(--bg-elevated)' : 'transparent',
        borderTop: isDragging ? '1px solid var(--border)' : 'none',
        borderBottom: '1px solid var(--border)',
        boxShadow: isDragging ? '0 12px 32px rgb(var(--rgb-gray-900) / 0.18)' : 'none',
      }}
    >
      {/* ── Name → muscle group → actions ── */}
      <div className="flex items-start gap-2.5">
        {/*
          44px, not an icon-sized hit box. This is the control most likely to be
          used with a thumb, and the brief is explicit about no tiny buttons.

          Explicit pixels, not h-11/w-11. globals.css sets `html { font-size:
          14px }`, so every rem-based Tailwind size renders at 87.5% — h-11 is
          38.5px, not the 44 the name implies, and this handle measured
          31.5×38.5 on a 390px viewport. Anything that has to be exactly 44
          says 44.
        */}
        {!readOnly && (
          <button
            type="button"
            aria-label={`Reorder ${exercise.name}`}
            {...dragHandleProps}
            className="-ml-1 flex h-[44px] w-[44px] shrink-0 cursor-grab touch-none items-center justify-center rounded-[10px] active:cursor-grabbing"
            style={{ color: 'var(--text-muted)' }}
          >
            <GripVertical size={18} />
          </button>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-[700]" style={{ color: 'var(--text-primary)' }}>
            {exercise.name}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {exercise.muscle_group && (
              <span
                className="rounded-full px-2 py-0.5 text-[12px] font-[700] uppercase tracking-wide"
                style={{ background: `color-mix(in srgb, ${tone} 10.2%, transparent)`, color: tone }}
              >
                {exercise.muscle_group}
              </span>
            )}
            <TrackingChip exercise={exercise} mode={mode} onCommit={commit} readOnly={readOnly} />
            {exercise.superset_group && (
              <span
                className="rounded-full px-2 py-0.5 text-[12px] font-[700]"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
              >
                Superset {exercise.superset_group}
              </span>
            )}
            {demo && (
              <a
                href={demo} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-[650]"
                style={{ color: 'var(--brand)' }}
              >
                <PlayCircle size={12} /> Demo
              </a>
            )}
          </div>
        </div>

        {!readOnly && (
          <div className="flex shrink-0 items-center gap-0.5">
            <IconButton label={`Duplicate ${exercise.name}`} onClick={onDuplicate ?? (() => {})}>
              <Copy size={16} />
            </IconButton>
            <IconButton label={`Remove ${exercise.name}`} onClick={onDelete ?? (() => {})} danger>
              <Trash2 size={16} />
            </IconButton>
          </div>
        )}
      </div>

      {/* ── Parameters ── */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {primary.map((f) => {
          if (isConfigSpec(f)) {
            return readOnly
              ? <StaticConfigField key={f.configKey} spec={f} exercise={exercise} />
              : <ConfigField key={f.configKey} spec={f} exercise={exercise} onCommit={commit} />;
          }
          return readOnly
            ? <StaticField key={String(f.key)} spec={f} exercise={exercise} />
            : <InlineField key={String(f.key)} spec={f} exercise={exercise} onCommit={commit} />;
        })}
      </div>

      {/* ── Where the rule takes this exercise ──
          One line, only when the rule actually moves this exercise. An
          exercise with no prescribed load under a weight rule is not
          progressed at all — inventing a starting weight to show a ramp from
          would be a number the trainer never wrote. */}
      {preview && <RampLine preview={preview} exercise={exercise} kind={kind} />}

      {/* ── Cardio prescription, when one was saved from the calculator ── */}
      {kind === 'cardio' && (
        <CardioPrescriptionLine exercise={exercise} onCommit={commit} readOnly={readOnly} />
      )}

      {/* ── Intensity detail, folded away ──
          Sets/reps/weight/rest are set on nearly every exercise; tempo and RPE
          are not. Showing all seven at once is the spreadsheet feeling the
          redesign is trying to remove. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={`advanced-${exercise.id}`}
        className="mt-3 flex h-[44px] items-center gap-1 text-[12px] font-[650]"
        style={{ color: 'var(--text-muted)' }}
      >
        <ChevronDown
          size={14}
          aria-hidden
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .18s' }}
        />
        {open ? 'Fewer options' : 'More options'}
      </button>

      {open && (
        <m.div
          id={`advanced-${exercise.id}`}
          initial={reduce ? false : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          transition={{ duration: reduce ? 0 : 0.18 }}
          className="overflow-hidden"
        >
          {/* Two rows of two rather than three-then-one: a lone field on its
              own row at 390px reads as a mistake, and 2×2 keeps each box wide
              enough for "3-1-2-0" to fit without scrolling inside itself. */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {advanced.map((f) => (
              isConfigSpec(f)
                ? (readOnly
                  ? <StaticConfigField key={f.configKey} spec={f} exercise={exercise} />
                  : <ConfigField key={f.configKey} spec={f} exercise={exercise} onCommit={commit} />)
                : (readOnly
                  ? <StaticField key={String(f.key)} spec={f} exercise={exercise} />
                  : <InlineField key={String(f.key)} spec={f} exercise={exercise} onCommit={commit} />)
            ))}
          </div>
          <PlanList label="Alternatives" items={exercise.alternatives} />
          <PlanList label="Cues" items={exercise.cues} />
          {repBased && <DropSetField exercise={exercise} onCommit={commit} readOnly={readOnly} />}
        </m.div>
      )}

      {/* ── Coach notes ── */}
      {(!readOnly || exercise.notes) && (
        <div className="mt-3 flex items-start gap-2">
          <StickyNote size={14} className="mt-2.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          {readOnly ? (
            <p className="min-h-[44px] w-full px-1 py-2.5 text-[13px]" style={{ ...inputStyle, color: 'var(--text-muted)' }}>
              {exercise.notes}
            </p>
          ) : (
            <NotesField exercise={exercise} onCommit={commit} />
          )}
        </div>
      )}
    </m.div>
  );
}

/**
 * "W1 60 → W12 87.5 kg" — one line, only where the rule actually moves.
 *
 * Rendered from the SERVER's preview rather than recomputed here. The client's
 * workout log resolves week N server-side too, and a second implementation of
 * the same arithmetic in TypeScript would eventually disagree with it — at
 * which point the builder promises a number the gym floor never shows.
 */
function RampLine({
  preview, exercise, kind,
}: { preview: ProgressionPreview; exercise: WorkoutPlanExercise; kind: TrackingKind }) {
  const { first, last } = preview;

  // The preview was computed from the numbers as they were when the plan was
  // fetched. Change the squat from 60 to 80 and it still reads "W1 60 → W12
  // 87.5" — a prescription for a weight this exercise no longer carries,
  // sitting directly under the field that contradicts it. The parent re-reads
  // the ramp once the edit saves; until then, saying nothing beats saying
  // something wrong.
  const stale = (first.target_weight ?? null) !== (exercise.target_weight ?? null)
    || (first.reps ?? null) !== (exercise.reps ?? null)
    || (first.rpe ?? null) !== (exercise.rpe ?? null);
  if (stale) return null;

  // Which measure moved decides what to print. Nothing moved (a bodyweight
  // exercise under a weight rule, an exercise with no RPE under an RPE rule)
  // means there is no ramp to show, and a flat "60 → 60" is noise.
  // Reps are not shown on a hold, carry or run, so a reps rule moving the
  // (hidden) column must not surface as "12 → 16 reps" under a plank.
  const repBased = kind === 'load_reps' || kind === 'reps';
  const moved =
    kind !== 'cardio' && first.target_weight !== last.target_weight
      ? { from: first.target_weight, to: last.target_weight, unit: 'kg' }
      : repBased && first.reps !== last.reps ? { from: first.reps, to: last.reps, unit: 'reps' }
        : first.rpe !== last.rpe ? { from: first.rpe, to: last.rpe, unit: 'RPE' }
          : null;
  if (!moved || moved.from == null || moved.to == null) return null;

  return (
    <div className="mt-2 flex items-center gap-1.5 text-[12px] font-[650]" style={{ color: 'var(--text-muted)' }}>
      <TrendingUp size={12} style={{ color: 'var(--brand)' }} />
      <span>
        W{first.week} {moved.from} → W{last.week}{' '}
        <span className="font-[800]" style={{ color: 'var(--text-primary)' }}>{moved.to}</span> {moved.unit}
      </span>
    </div>
  );
}

/** A parameter in a generated week: the same value, with nothing to type into. */
function StaticField({ spec, exercise }: { spec: FieldSpec; exercise: WorkoutPlanExercise }) {
  const v = exercise[spec.key as keyof WorkoutPlanExercise];
  const text = v === null || v === undefined || v === '' ? '—' : String(v);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[12px] font-[700] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        {spec.label}
      </span>
      <div
        className="flex h-[44px] items-center justify-center gap-0.5 px-1.5"
        style={inputStyle}
      >
        <span className="truncate text-[14px] font-[700]" style={{ color: 'var(--text-primary)' }}>{text}</span>
        {spec.suffix && text !== '—' && (
          <span className="text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>{spec.suffix}</span>
        )}
      </div>
    </div>
  );
}

/**
 * Alternatives and cues: written by the generator or the AI, shown as written.
 *
 * These are reference text, not prescription, so there is nothing to type into
 * on this card — the trainer who wants a different substitute changes the
 * exercise, not a string.
 */
function PlanList({
  label, items,
}: { label: string; items?: Array<string | { name: string; reason?: string }> | null }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="pt-1">
      <span className="text-[12px] font-[700] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      <ul className="mt-0.5 space-y-0.5 text-[12px]" style={{ color: 'var(--text-primary)' }}>
        {items.map((item, i) => {
          const text = typeof item === 'string' ? item : item.name;
          const reason = typeof item === 'string' ? null : item.reason;
          return (
            <li key={`${text}-${i}`}>
              {text}
              {reason ? <span style={{ color: 'var(--text-muted)' }}> — {reason}</span> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Drop sets, stored in `config` rather than a column of its own.
 *
 * A toggle and a count, because that is the whole prescription: "after the
 * last working set, strip the weight and go again, twice". Everything past
 * that — how much to strip, whether to rest — is studio convention a trainer
 * writes in the notes, and a field per convention is how this card becomes the
 * spreadsheet it exists to replace.
 *
 * `config` is a loose JSON column (migration 136) precisely so a set method
 * ships without a migration; this is its first real use.
 */
function DropSetField({
  exercise, onCommit, readOnly,
}: { exercise: WorkoutPlanExercise; onCommit: (p: WorkoutExerciseInput) => void; readOnly?: boolean }) {
  const cfg = (exercise.config ?? {}) as Record<string, unknown>;
  const raw = Number(cfg.drop_sets);
  const drops = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;

  if (readOnly) {
    if (drops === 0) return null;
    return (
      <p className="pt-2 text-[12px] font-[650]" style={{ color: 'var(--text-muted)' }}>
        {drops} drop set{drops === 1 ? '' : 's'} after the last working set
      </p>
    );
  }

  // Writing the WHOLE config back, not just this key: `config` is one JSON
  // column, so a patch of `{ drop_sets: n }` replaces whatever else lives in
  // it. Spreading the current value keeps a future key from being erased by
  // a trainer toggling drop sets.
  const set = (n: number) => {
    const next = { ...cfg };
    if (n <= 0) delete next.drop_sets; else next.drop_sets = n;
    onCommit({ config: Object.keys(next).length === 0 ? null : next });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 pt-3">
      <span className="text-[12px] font-[700] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        Drop sets
      </span>
      <div className="flex gap-1.5" role="radiogroup" aria-label={`Drop sets for ${exercise.name}`}>
        {[0, 1, 2, 3].map((n) => {
          const active = n === drops;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => set(n)}
              className="flex h-[44px] min-w-[44px] items-center justify-center rounded-[12px] px-2.5 text-[12.5px] font-[700]"
              style={{
                background: active ? 'var(--brand)' : 'transparent',
                color: active ? '#fff' : 'var(--text-muted)',
                border: `1px solid ${active ? 'var(--brand)' : 'var(--border)'}`,
              }}
            >
              {n === 0 ? 'None' : n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * What this row is measured in, and — when the library allows more than one —
 * the switch. A plank can be prescribed as a 45s hold or as reps of plank
 * shoulder taps; the default is the library's, the choice is the trainer's.
 *
 * Stored as `config.tracking_mode`, written back with the rest of config so a
 * drop-set count or a time target already there survives the change.
 */
function TrackingChip({
  exercise, mode, onCommit, readOnly,
}: {
  exercise: WorkoutPlanExercise;
  mode: TrackingMode | null;
  onCommit: (p: WorkoutExerciseInput) => void;
  readOnly?: boolean;
}) {
  const options = allowedModes(exercise);
  if (!mode) return null;
  const chipStyle: React.CSSProperties = { background: 'var(--bg-subtle)', color: 'var(--text-muted)' };

  if (readOnly || options.length < 2) {
    return (
      <span className="rounded-full px-2 py-0.5 text-[12px] font-[700]" style={chipStyle}>
        {TRACKING_MODE_LABEL[mode]}
      </span>
    );
  }

  const change = (next: TrackingMode) => {
    const cfg = { ...((exercise.config ?? {}) as Record<string, unknown>) };
    if (next === exercise.prescription_mode_primary) delete cfg.tracking_mode;
    else cfg.tracking_mode = next;
    onCommit({ config: Object.keys(cfg).length === 0 ? null : cfg });
  };

  return (
    <FormField label={`Track ${exercise.name} by`} labelHidden className="shrink-0">
      <SelectInput
        value={mode}
        onChange={(e) => change(e.target.value as TrackingMode)}
        // 44px like every other control here — this one is tapped at the rack.
        className="h-[44px] w-auto cursor-pointer rounded-[12px] px-2.5 pr-7 text-[12px] font-[700]"
        style={{ ...chipStyle, border: 0 }}
      >
        {options.map((m) => <option key={m} value={m}>{TRACKING_MODE_LABEL[m]}</option>)}
      </SelectInput>
    </FormField>
  );
}

/** A config-held target as the field shows it: minutes for cardio time. */
function configText(exercise: WorkoutPlanExercise, spec: ConfigSpec): string {
  const raw = (exercise.config ?? {})[spec.configKey];
  const n = raw === null || raw === undefined || raw === '' ? null : Number(raw);
  if (n === null || !Number.isFinite(n)) return '';
  return String(spec.minutes ? Math.round((n / 60) * 10) / 10 : n);
}

function StaticConfigField({ spec, exercise }: { spec: ConfigSpec; exercise: WorkoutPlanExercise }) {
  const text = configText(exercise, spec) || '—';
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[12px] font-[700] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        {spec.label}
      </span>
      <div className="flex h-[44px] items-center justify-center gap-0.5 px-1.5" style={inputStyle}>
        <span className="truncate text-[14px] font-[700]" style={{ color: 'var(--text-primary)' }}>{text}</span>
        {text !== '—' && (
          <span className="text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>{spec.suffix}</span>
        )}
      </div>
    </div>
  );
}

/**
 * A time or distance target, edited like any other field but stored inside
 * `config`. The whole object is written back — `config` is one JSON column,
 * so a patch of just this key would erase drop sets or the tracking override.
 */
function ConfigField({
  spec, exercise, onCommit,
}: { spec: ConfigSpec; exercise: WorkoutPlanExercise; onCommit: (p: WorkoutExerciseInput) => void }) {
  const asText = configText(exercise, spec);
  const [draft, setDraft] = useState(asText);
  const lastCommitted = useRef(asText);

  useEffect(() => {
    if (asText !== lastCommitted.current) {
      lastCommitted.current = asText;
      setDraft(asText);
    }
  }, [asText]);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed === lastCommitted.current) return;
    const cfg = { ...((exercise.config ?? {}) as Record<string, unknown>) };
    if (trimmed === '') {
      delete cfg[spec.configKey];
      if (spec.distanceUnit) delete cfg.distance_unit;
    } else {
      const n = Number(trimmed.replace(',', '.'));
      if (!Number.isFinite(n) || n < (spec.min ?? 0) || (spec.integer && !Number.isInteger(n))) {
        setDraft(lastCommitted.current);
        return;
      }
      cfg[spec.configKey] = spec.minutes ? Math.round(n * 60) : n;
      if (spec.distanceUnit) cfg.distance_unit = spec.distanceUnit;
    }
    lastCommitted.current = trimmed;
    onCommit({ config: Object.keys(cfg).length === 0 ? null : cfg });
  };

  return (
    <FormField label={spec.label} density="compact">
      <div className="flex items-center overflow-hidden" style={inputStyle}>
        <TextInput
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') { setDraft(lastCommitted.current); e.currentTarget.blur(); }
          }}
          inputMode="decimal"
          placeholder="—"
          aria-label={`${spec.label} (${spec.suffix}) for ${exercise.name}`}
          className="h-[44px] w-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-1.5 text-center text-[14px] font-[700]"
          style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)' }}
        />
        {draft !== '' && (
          <span className="shrink-0 pr-2 text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>
            {spec.suffix}
          </span>
        )}
      </div>
    </FormField>
  );
}

/** A config number, or null. `Number(null)` is 0, so guard before coercing. */
function configNumber(config: Record<string, unknown>, key: string): number | null {
  const raw = config[key];
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function configString(config: Record<string, unknown>, key: string): string | null {
  const raw = config[key];
  return typeof raw === 'string' && raw.trim() !== '' ? raw : null;
}

/**
 * The persisted cardio prescription, plus an explicit Apply action for a draft
 * saved from the Cardio & FITT calculator.
 *
 * The draft lives in localStorage under one key. This line listens for the
 * calculator's change event so every cardio row in an open builder updates,
 * and clears the draft after the first row applies it. Nothing is written to a
 * plan until Apply is pressed.
 */
function CardioPrescriptionLine({
  exercise, onCommit, readOnly,
}: {
  exercise: WorkoutPlanExercise;
  onCommit: (p: WorkoutExerciseInput) => void;
  readOnly?: boolean;
}) {
  const [draft, setDraft] = useState<CardioPlanDraft | null>(null);

  useEffect(() => {
    const refresh = () => setDraft(readCardioPlanDraft());
    refresh();
    if (typeof window === 'undefined') return undefined;
    window.addEventListener(CARDIO_PLAN_DRAFT_EVENT, refresh);
    return () => window.removeEventListener(CARDIO_PLAN_DRAFT_EVENT, refresh);
  }, []);

  const config = (exercise.config ?? {}) as Record<string, unknown>;
  const min = configNumber(config, 'target_heart_rate_min');
  const max = configNumber(config, 'target_heart_rate_max');
  const single = configNumber(config, 'target_heart_rate');
  const basis = configString(config, 'target_heart_rate_basis');
  const intensity = getK11IntensityBand(configString(config, 'cardio_intensity'));
  const program = CARDIO_PROGRAM_TYPES.find(
    (type) => type.key === configString(config, 'cardio_program_type'),
  );
  const frequency = configNumber(config, 'cardio_frequency_per_week');
  const mainWork = configNumber(config, 'cardio_main_work_minutes');
  const progressionPhase = getProgressionPhase(configString(config, 'cardio_progression_phase'));
  const progressionPercent = configNumber(config, 'cardio_progression_intensity_percent');

  const persistedRange = min != null && max != null ? `${min}–${max} BPM` : null;
  const persistedTarget = persistedRange ?? (single != null ? `${single} BPM` : null);
  const hasPersisted = persistedTarget != null;
  const canApply = draft != null && !readOnly;

  if (!hasPersisted && !canApply) return null;

  const apply = () => {
    if (!draft) return;
    const next = { ...((exercise.config ?? {}) as Record<string, unknown>), ...draft.config };
    onCommit({ config: next });
    clearCardioPlanDraft();
    setDraft(null);
  };

  const dismiss = () => {
    clearCardioPlanDraft();
    setDraft(null);
  };

  return (
    <div
      className="mt-2 rounded-[10px] border px-2.5 py-2 text-[12px]"
      style={{ borderColor: 'var(--border)', background: 'var(--bg-subtle)' }}
    >
      {hasPersisted && (
        <p style={{ color: 'var(--text-muted)' }}>
          <span className="font-[750]" style={{ color: 'var(--text-primary)' }}>Prescribed:</span>{' '}
          {intensity ? `${intensity.label} · ` : ''}
          {persistedTarget}
          {basis ? ` (${basis})` : ''}
          {frequency != null ? ` · ${frequency}×/week` : ''}
          {mainWork != null ? ` · ${mainWork} min main work` : ''}
          {program ? ` · ${program.label}` : ''}
          {progressionPhase
            ? ` · ${progressionPhase.label}${progressionPercent != null ? ` (${progressionPercent}% HRR)` : ''}`
            : ''}
        </p>
      )}

      {canApply && draft && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span style={{ color: 'var(--text-muted)' }}>
            Saved: {draft.summary.intensityLabel} · {draft.summary.minBpm}–{draft.summary.maxBpm} BPM ·{' '}
            {draft.summary.frequencyPerWeek}×/week · {draft.summary.mainWorkMinutes} min main work
          </span>
          <button
            type="button"
            onClick={apply}
            className="h-[36px] rounded-[9px] px-3 text-[12px] font-[750] text-white"
            style={{ background: 'var(--brand)' }}
          >
            Apply
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss saved cardio prescription"
            className="h-[36px] rounded-[9px] border px-2.5 text-[12px] font-[700]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

function IconButton({
  children, label, onClick, danger,
}: { children: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] transition-colors"
      style={{ color: danger ? 'var(--danger-text)' : 'var(--text-muted)' }}
    >
      {children}
    </button>
  );
}

/**
 * A field, drawn as a rule rather than a box.
 *
 * Four filled boxes per exercise, inside a page of boxes, is the look this
 * screen was asked to lose. An underline still reads as "type here" — it is
 * the oldest form-field affordance there is — and the 44px height that makes
 * it thumb-sized is unchanged, so nothing about the target moves.
 */
const inputStyle: React.CSSProperties = {
  background: 'transparent',
  borderBottom: '1px solid var(--border)',
  color: 'var(--text-primary)',
};

/**
 * One inline-edited parameter.
 *
 * Draft state is local and syncs down only when the committed value changes,
 * so a server echo cannot overwrite what the trainer is mid-way through typing.
 */
function InlineField({
  spec, exercise, onCommit,
}: { spec: FieldSpec; exercise: WorkoutPlanExercise; onCommit: (p: WorkoutExerciseInput) => void }) {
  const committed = exercise[spec.key as keyof WorkoutPlanExercise];
  const asText = committed === null || committed === undefined ? '' : String(committed);
  const [draft, setDraft] = useState(asText);
  const lastCommitted = useRef(asText);

  useEffect(() => {
    // Only adopt an external change if it differs from what we last sent up.
    // Without this guard the optimistic echo of our own edit resets the field.
    if (asText !== lastCommitted.current) {
      lastCommitted.current = asText;
      setDraft(asText);
    }
  }, [asText]);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed === lastCommitted.current) return;

    let value: string | number | null;
    if (trimmed === '') {
      value = null;                       // clearing is a legitimate edit
    } else if (spec.mode === 'text') {
      value = trimmed;
    } else {
      const n = Number(trimmed);
      if (!Number.isFinite(n)) { setDraft(lastCommitted.current); return; }
      value = n;                          // 0 is a real prescription, not a falsy blank
    }
    lastCommitted.current = trimmed;
    onCommit({ [spec.key]: value } as WorkoutExerciseInput);
  };

  return (
    <FormField label={spec.label} density="compact">
      {/*
        The unit sits BESIDE the input, not on top of it.

        It used to be an absolutely-positioned span over the input's right
        edge, which works only while the value is narrow. At 390px each of
        these four fields is about 70px wide, and a 1000 kg prescription
        rendered as "1000" with "kg" painted across the final zero — the
        number and its unit were unreadable together, which is the one thing
        the field has to do. Padding could not fix it: an overlay is outside
        the input's box, so no amount of padding stops the text reaching it.

        As a flex row the input genuinely ends before the unit, so a long
        value scrolls within its own box and can never collide.
      */}
      <div
        className="flex items-center overflow-hidden"
        style={inputStyle}
      >
        <TextInput
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') { setDraft(lastCommitted.current); e.currentTarget.blur(); }
          }}
          inputMode={spec.mode === 'text' ? 'text' : spec.mode === 'decimal' ? 'decimal' : 'numeric'}
          placeholder="—"
          className="h-[44px] w-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-1.5 text-center text-[14px] font-[700]"
          style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)' }}
        />
        {spec.suffix && draft !== '' && (
          <span
            className="shrink-0 pr-2 text-[12px] font-[600]"
            style={{ color: 'var(--text-muted)' }}
          >
            {spec.suffix}
          </span>
        )}
      </div>
    </FormField>
  );
}

function NotesField({
  exercise, onCommit,
}: { exercise: WorkoutPlanExercise; onCommit: (p: WorkoutExerciseInput) => void }) {
  const committed = exercise.notes ?? '';
  const [draft, setDraft] = useState(committed);
  const last = useRef(committed);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (committed !== last.current) { last.current = committed; setDraft(committed); }
  }, [committed]);

  /**
   * Grow to fit the note.
   *
   * `rows={1}` with a 44px min-height clipped anything longer than two lines:
   * a three-line coaching cue rendered as 44px of box with 114px of text inside
   * it, cut off mid-word. `resize-y` was the escape hatch, but a phone has no
   * resize handle to drag, so on the device this screen is designed for the
   * rest of the note was simply unreachable. The note is the one field a
   * trainer writes prose into; it has to be readable without being edited.
   */
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(44, el.scrollHeight)}px`;
  }, [draft]);

  return (
    <FormField label={`Coach notes for ${exercise.name}`} labelHidden className="w-full">
      <TextArea
        ref={ref}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const v = draft.trim();
          if (v === last.current) return;
          last.current = v;
          onCommit({ notes: v === '' ? null : v });
        }}
        rows={1}
        className="min-h-[44px] w-full resize-none overflow-hidden rounded-none px-1 py-2.5 text-[13px]"
        style={{ ...inputStyle, border: 'none', borderBottom: '1px solid var(--border)' }}
      />
    </FormField>
  );
}
