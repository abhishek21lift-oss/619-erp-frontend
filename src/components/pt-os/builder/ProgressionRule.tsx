'use client';

// "How does this programme get harder?" — asked once, answered for every week.
//
// ── The problem it replaces ───────────────────────────────────────────────
//
// A programme stored ONE week and repeated it. So a trainer either accepted
// identical numbers for twelve weeks, or opened the builder every Monday and
// retyped them. The obvious alternative — author all twelve weeks — is 48
// day-plans for a 4-day split, which is exactly the spreadsheet feeling this
// redesign exists to remove.
//
// So the trainer answers one question instead: +2.5 kg a week, or +1 rep a
// week, or +0.5 RPE a week. Weeks 2..N are derived from week 1 and that rule.
// Nothing is stored per week, and any week can still be overridden by hand.
//
// ── Why the whole thing is four controls and not a rules engine ───────────
//
// What a coach writes on a whiteboard is "add 2.5 kg a week". Every extra knob
// is one more field standing between a trainer and a saved programme, and the
// escape hatch for the genuinely complex case already exists: write real rows
// for that week.
//
// ── Why it commits on change, not on blur ─────────────────────────────────
//
// The type and cadence are <select>s and the chips are buttons — a change IS
// the decision, there is no half-typed state to protect. The amount is a text
// field and commits on blur like every other number in the builder.

import { useEffect, useRef, useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { ChevronDown, Moon, TrendingUp } from 'lucide-react';
import type { ProgressionType, WorkoutPlan } from '@/lib/api';
import { FormField, SelectInput, TextInput } from '@/components/ui/form';

/** The unit and a sane default step for each rule, so the amount is never blank. */
const RULES: Record<ProgressionType, { label: string; unit: string; step: number; hint: string }> = {
  none: { label: 'Stays the same', unit: '', step: 0, hint: 'Every week repeats week 1 exactly.' },
  weight: { label: 'Add weight', unit: 'kg', step: 2.5, hint: 'Added to each exercise’s prescribed load.' },
  reps: { label: 'Add reps', unit: 'reps', step: 1, hint: 'Added to each exercise’s prescribed reps.' },
  rpe: { label: 'Push intensity', unit: 'RPE', step: 0.5, hint: 'Raises the target RPE, capped at 10.' },
  // Not offered here: a block plan stores every week, so there is no per-week
  // rule to pick. The entry exists because the database accepts the type.
  block: { label: 'Block periodisation', unit: '', step: 0, hint: 'Weeks come from the plan’s stored block, not a rule.' },
};

const ORDER: ProgressionType[] = ['none', 'weight', 'reps', 'rpe'];

export interface ProgressionRuleProps {
  plan: WorkoutPlan;
  /** Persists the rule and hands back the server's plan (with a fresh preview). */
  onChange: (patch: {
    progression_type: ProgressionType;
    progression_amount: number | null;
    progression_every_weeks: number;
    deload_every_weeks?: number | null;
    deload_intensity_pct?: number | null;
  }) => void;
}

export default function ProgressionRule({ plan, onChange }: ProgressionRuleProps) {
  const type = plan.progression_type ?? 'none';
  const every = plan.progression_every_weeks ?? 1;
  const rule = RULES[type];
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);

  const committed = plan.progression_amount == null ? '' : String(plan.progression_amount);
  const [amount, setAmount] = useState(committed);
  const last = useRef(committed);

  // Deload cadence and intensity. NULL is "off", which is every plan that
  // never opted in; the server stores the same pair, so the UI has no third
  // state to reconcile.
  const deloadEvery = plan.deload_every_weeks ?? null;
  const deloadPct = plan.deload_intensity_pct ?? 60;
  const [pct, setPct] = useState(String(deloadPct));
  const lastPct = useRef(String(deloadPct));

  useEffect(() => {
    const next = String(plan.deload_intensity_pct ?? 60);
    if (next !== lastPct.current) { lastPct.current = next; setPct(next); }
  }, [plan.deload_intensity_pct]);

  const setDeload = (weeks: number | null, intensity = deloadPct) => {
    onChange({
      progression_type: type,
      progression_amount: plan.progression_amount ?? null,
      progression_every_weeks: every,
      deload_every_weeks: weeks,
      deload_intensity_pct: weeks == null ? null : intensity,
    });
  };

  const commitPct = () => {
    const trimmed = pct.trim();
    if (trimmed === lastPct.current) return;
    const n = Number(trimmed);
    // 30-100 is the database's range; anything else would be rejected on
    // save, so it is refused here where it can still be corrected.
    if (!Number.isFinite(n) || n < 30 || n > 100) { setPct(lastPct.current); return; }
    lastPct.current = trimmed;
    setDeload(deloadEvery ?? 4, n);
  };

  useEffect(() => {
    if (committed !== last.current) { last.current = committed; setAmount(committed); }
  }, [committed]);

  const pickType = (next: ProgressionType) => {
    if (next === type) return;
    if (next === 'none') {
      onChange({ progression_type: 'none', progression_amount: null, progression_every_weeks: every });
      return;
    }
    // A rule with no amount cannot progress anything, and the database rejects
    // the pair outright. Each rule has its own unit and usual step, so changing
    // the type resets the amount: 2.5 was kilos, not 2.5 reps.
    const value = RULES[next].step;
    last.current = String(value);
    setAmount(String(value));
    onChange({ progression_type: next, progression_amount: value, progression_every_weeks: every });
  };

  const commitAmount = () => {
    const trimmed = amount.trim();
    if (trimmed === last.current) return;
    const n = Number(trimmed);
    // Zero and negatives are rejected rather than stored: "add 0 kg a week" is
    // the 'none' rule wearing a disguise, and a negative would quietly walk a
    // client's load backwards for twelve weeks.
    if (!Number.isFinite(n) || n <= 0) { setAmount(last.current); return; }
    last.current = trimmed;
    onChange({ progression_type: type, progression_amount: n, progression_every_weeks: every });
  };

  const summary = type === 'none'
    ? 'Stays the same every week'
    : `${rule.label} ${committed || rule.step} ${rule.unit} ${every === 1 ? 'every week' : `every ${every} weeks`}`;

  return (
    <div
      className="rounded-[20px]"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
    >
      {/* The rule is a setting, not the work. One line says what it is; the
          controls only appear when the trainer opens them. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="progression-rule-body"
        className="flex min-h-[56px] w-full items-center gap-2.5 px-4 py-2.5 text-left"
      >
        <TrendingUp size={15} style={{ color: 'var(--brand)' }} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-[700] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            Progression
          </span>
          <span className="block truncate text-[13px] font-[750]" style={{ color: 'var(--text-primary)' }}>
            {summary}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[12px] font-[700]" style={{ color: 'var(--brand)' }}>
          {open ? 'Done' : 'Change'}
          <ChevronDown
            size={14}
            aria-hidden
            style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .18s' }}
          />
        </span>
      </button>

      {open && (
        <m.div
          id="progression-rule-body"
          initial={reduce ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.16 }}
          className="border-t px-4 pb-4 pt-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <p className="text-[13px] font-[750]" style={{ color: 'var(--text-primary)' }}>
            Each week, the programme…
          </p>

          {/* Two rows of two rather than three-then-one: four rules in a wrap
              left a lone chip on its own line, which reads as a mistake. */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Progression rule">
            {ORDER.map((t) => {
              const active = t === type;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => pickType(t)}
                  className="flex h-[44px] items-center justify-center rounded-[14px] px-3 text-[12.5px] font-[700] transition-[background,box-shadow]"
                  style={{
                    background: active ? 'var(--gradient-brand)' : 'var(--bg-subtle)',
                    color: active ? '#fff' : 'var(--text-muted)',
                    border: `1px solid ${active ? 'transparent' : 'var(--border)'}`,
                    boxShadow: active ? '0 4px 14px -4px rgb(var(--rgb-brand) / 0.5)' : 'none',
                  }}
                >
                  {RULES[t].label}
                </button>
              );
            })}
          </div>

          {type === 'none' ? (
            <p className="mt-2.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {rule.hint}
            </p>
          ) : (
            <m.div
              initial={reduce ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.16 }}
              className="mt-3"
            >
              <div className="flex flex-wrap items-end gap-2">
                <FormField label="By" density="compact">
                  <div
                    className="flex w-[104px] items-center overflow-hidden rounded-[12px]"
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                  >
                    <TextInput
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      onBlur={commitAmount}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                        if (e.key === 'Escape') { setAmount(last.current); e.currentTarget.blur(); }
                      }}
                      inputMode="decimal"
                      aria-label={`Amount to add per step, in ${rule.unit}`}
                      className="h-[44px] w-full min-w-0 flex-1 bg-transparent px-2 text-center text-[14px] font-[700]"
                      style={{ background: 'transparent', border: 'none', borderRadius: 0, color: 'var(--text-primary)' }}
                    />
                    <span className="shrink-0 pr-2 text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>
                      {rule.unit}
                    </span>
                  </div>
                </FormField>

                <FormField label="Every" density="compact">
                  <SelectInput
                    value={every}
                    onChange={(e) => onChange({
                      progression_type: type,
                      progression_amount: plan.progression_amount ?? null,
                      progression_every_weeks: Number(e.target.value),
                    })}
                    className="h-[44px] rounded-[12px] px-2.5 pr-8 text-[13px] font-[700]"
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>{n === 1 ? 'week' : `${n} weeks`}</option>
                    ))}
                  </SelectInput>
                </FormField>
              </div>
              <p className="mt-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {rule.hint} Week 1 is always the numbers you type below.
              </p>
            </m.div>
          )}

          {/* Deloads are opt-in and orthogonal to the rule: a plan that adds
              weight every week can still cut load every fourth week. */}
          <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[12.5px] font-[700]" style={{ color: 'var(--text-primary)' }}>
                <Moon size={13} aria-hidden style={{ color: 'var(--brand)' }} />
                Deload week
              </span>
              {deloadEvery == null ? (
                <button
                  type="button"
                  onClick={() => setDeload(4)}
                  className="flex h-[36px] items-center rounded-[10px] px-3 text-[12px] font-[700]"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--brand)', border: '1px solid var(--border)' }}
                >
                  Add one
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setDeload(null)}
                  className="flex h-[36px] items-center rounded-[10px] px-3 text-[12px] font-[700]"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                >
                  Remove
                </button>
              )}
            </div>

            {deloadEvery == null ? (
              <p className="mt-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Every week adds load. A deload cuts the prescribed weight on a fixed cadence.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <FormField label="Every" density="compact">
                  <SelectInput
                    value={deloadEvery}
                    onChange={(e) => setDeload(Number(e.target.value))}
                    aria-label="Deload every N weeks"
                    className="h-[44px] rounded-[12px] px-2.5 pr-8 text-[13px] font-[700]"
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                  >
                    {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>{n} weeks</option>
                    ))}
                  </SelectInput>
                </FormField>
                <FormField label="At" density="compact">
                  <div
                    className="flex w-[104px] items-center overflow-hidden rounded-[12px]"
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                  >
                    <TextInput
                      value={pct}
                      onChange={(e) => setPct(e.target.value)}
                      onBlur={commitPct}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                        if (e.key === 'Escape') { setPct(lastPct.current); e.currentTarget.blur(); }
                      }}
                      inputMode="numeric"
                      aria-label="Deload intensity, percent of the prescribed load"
                      className="h-[44px] w-full min-w-0 flex-1 bg-transparent px-2 text-center text-[14px] font-[700]"
                      style={{ background: 'transparent', border: 'none', borderRadius: 0, color: 'var(--text-primary)' }}
                    />
                    <span className="shrink-0 pr-2 text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>
                      % load
                    </span>
                  </div>
                </FormField>
              </div>
            )}
          </div>
        </m.div>
      )}
    </div>
  );
}
