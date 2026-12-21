'use client';

// The AI Coach board — who to contact next, one contact at a time.

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { m, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle, ChevronRight, Clock, MessageCircle, Phone, ShieldCheck, Sparkles,
} from 'lucide-react';
import {
  buildCoachInsights, reachable, whatsappLink, telLink,
  type CoachBirthday, type CoachReview, type Urgency,
} from '@/lib/coach-insights';
import {
  pastel as vivid, enamelFill, obsidianSurface, iridescentBorder, obsidianInk,
  obsidianTones, obsidianPanel, aiAction, greenAction, type EnamelTone,
} from '@/components/dashboards/pastelTheme';
import type { DashData, OpsData } from '@/components/dashboards/PtOsDashboard';
import { EASE } from './dashboardShared';

// ─── Section 6 — AI Coach ──────────────────────────────────────────────────────
//
// This was the "AI Copilot", and it read as a wall of alerts: six aggregate
// numbers off the dashboard summary, each rendered as a tinted box with a
// sentence in it. It could say "3 packages expired" but not whose, so every
// card was a dead end that dropped you on a list page to start the search
// again. Colour was the only thing carrying urgency.
//
// It now reads the rows rather than the totals — renewals_due, top_dues and
// birthdays each carry a name and a mobile number — so an insight knows who it
// is about and can offer to message them. The prioritisation lives in
// lib/coach-insights.ts, away from the rendering, because the ordering is the
// part with judgement in it.
//
// ── One action at a time ──────────────────────────────────────────────────
//
// You cannot WhatsApp five people in one click, and a button that pretends
// otherwise is worse than one that doesn't. The Suggested Action bar works on
// the selected insight and walks its cohort one contact at a time, naming who
// is next and counting down what is left. That is honest about what a tap
// does, and it is still one tap per client.
export function AICoach({ d, ops, birthdays, studioName, excludeTop = false, reviews = [], opsFailed = false }: {
  d: DashData;
  ops: OpsData | null;
  birthdays: CoachBirthday[];
  studioName: string;
  /** Submitted member workouts the trainer still has to review. */
  reviews?: CoachReview[];
  /** The cockpit's Do this next card promotes insights[0]; the board then
   *  lists the remainder so the same action never renders twice. */
  excludeTop?: boolean;
  /** Renewals/dues/unbooked could not be read, so "all clear" would be a
   *  claim about data this board never saw. */
  opsFailed?: boolean;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();

  const insights = useMemo(() => buildCoachInsights({
    dash: d,
    renewals: ops?.renewals_due?.map((r) => ({
      id: r.id, name: r.name, mobile: r.mobile,
      days_left: r.days_left, balance_amount: r.balance_amount,
    })),
    dues: ops?.top_dues?.map((t) => ({
      id: t.id, name: t.name, mobile: t.mobile,
      balance_amount: t.balance_amount, due_status: t.due_status,
    })),
    unscheduled: ops?.today_unscheduled?.map((u) => ({
      client_id: u.client_id, client_name: u.client_name,
      client_mobile: u.client_mobile, plan_name: u.plan_name,
      start_time: u.start_time,
    })),
    birthdays,
    reviews,
    studioName,
  }), [d, ops, birthdays, reviews, studioName]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Which contact the next tap will reach. Reset whenever the cohort changes,
  // so switching insight never resumes halfway through a different list.
  const [cursor, setCursor] = useState(0);
  // Opening WhatsApp or the dialer is not proof anything was sent. The board
  // asks before advancing, for the same reason the card above it does: a
  // backed-out message must not skip the next client.
  const [confirming, setConfirming] = useState(false);

  const shown = excludeTop ? insights.slice(1) : insights;
  const selected = shown.find((i) => i.id === selectedId) ?? shown[0] ?? null;
  const targets = useMemo(() => (selected ? reachable(selected.contacts) : []), [selected]);
  const next = targets[Math.min(cursor, Math.max(targets.length - 1, 0))] ?? null;
  const remaining = Math.max(targets.length - cursor, 0);

  const pick = (id: string) => { setSelectedId(id); setCursor(0); setConfirming(false); };

  const act = (kind: 'whatsapp' | 'call') => {
    if (!selected || !next) return;
    const href = kind === 'whatsapp'
      ? whatsappLink(next, selected.message(next.name))
      : telLink(next);
    if (!href) return;
    // WhatsApp is a different origin; the dialer is a scheme handler. Both want
    // a new context so the dashboard is still here when the trainer comes back.
    window.open(href, kind === 'whatsapp' ? '_blank' : '_self', 'noopener,noreferrer');
    setConfirming(true);
  };

  const confirmContact = () => {
    setCursor((c) => Math.min(c + 1, targets.length));
    setConfirming(false);
  };

  const TONE: Record<Urgency, { fg: string; bg: string; border: string; label: string; enamel: EnamelTone; Icon: typeof AlertTriangle }> = {
    critical: { ...obsidianTones.critical, Icon: AlertTriangle },
    warning:  { ...obsidianTones.warning, Icon: Clock },
    info:     { ...obsidianTones.info, Icon: Sparkles },
  };

  const done = shown.length === 0;
  // An empty board usually means all clear. With excludeTop it can instead
  // mean the promoted card above IS the whole list — claiming "nothing in
  // the next seven days" there would contradict the card the trainer just read.
  const promotedOnly = excludeTop && shown.length === 0 && insights.length > 0;

  // An empty board is a status, not a destination. It used to keep a full
  // card — icon tile, title, dated subhead, a 36px empty panel — for a
  // sentence that fits on one line, and pushed the money chapter down with it.
  if (promotedOnly || done) {
    return (
      <div className="relative overflow-hidden rounded-[26px] sm:rounded-[30px]" style={obsidianSurface}>
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={iridescentBorder} />
        <div className="relative flex items-center gap-3 px-4 py-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
            style={enamelFill('green')}>
            <ShieldCheck size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[14px] font-[820] tracking-[-0.015em]" style={{ color: obsidianInk.primary }}>AI Coach</h3>
            <p className="mt-0.5 truncate text-[12px] font-[600]" style={{ color: obsidianInk.soft }}>
              {promotedOnly
                ? (opsFailed ? 'Some checks did not load.' : 'Nothing else to review.')
                : (opsFailed ? 'Some checks did not load.' : 'Nothing needs you right now.')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[26px] p-4 sm:rounded-[30px] sm:p-5" style={obsidianSurface}>
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={iridescentBorder} />
      <div className="relative">
      {/* Header */}
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
          style={enamelFill('violet')}>
          <Sparkles size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-[820] tracking-[-0.015em] sm:text-[16px]" style={{ color: obsidianInk.primary }}>
            AI Coach
          </h3>
          <p className="text-[12px] font-[600]" style={{ color: obsidianInk.soft }}>
            <span aria-hidden>💡</span> Today
          </p>
        </div>
        {!done && (
          <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-[800] tabular-nums"
            style={{ background: obsidianTones.info.bg, color: obsidianTones.info.fg, border: `1px solid ${obsidianTones.info.border}` }}>
            {shown.length} to review
          </span>
        )}
      </div>

      {promotedOnly ? (
        <div className="flex items-center gap-2.5 rounded-[13px] px-3 py-2.5" style={obsidianPanel}>
          <ShieldCheck size={16} style={{ color: vivid.greenDeep }} />
          <p className="text-[12px] font-[700]" style={{ color: obsidianInk.primary }}>
            Nothing else to review.
          </p>
        </div>
      ) : done ? (
        <div className="flex flex-col items-center py-9 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-[15px]"
            style={enamelFill('green')}>
            <ShieldCheck size={22} />
          </span>
          <p className="mt-2.5 text-[13px] font-[750]" style={{ color: obsidianInk.primary }}>
            {opsFailed ? 'Some checks did not load' : 'Nothing needs you right now'}
          </p>
          <p className="mt-0.5 text-[12px]" style={{ color: obsidianInk.soft }}>
            {opsFailed
              ? 'Renewals and dues could not be checked. Try again before treating the day as clear.'
              : 'No expiries, dues or birthdays in the next seven days.'}
          </p>
        </div>
      ) : (
        <>
          {/* Insights — radiogroup, because picking one drives the action bar */}
          <div className="space-y-2" role="radiogroup" aria-label="Coaching insights">
            {shown.map((ins, i) => {
              const t = TONE[ins.urgency];
              const isSel = selected?.id === ins.id;
              return (
                <m.button
                  key={ins.id}
                  type="button"
                  role="radio"
                  aria-checked={isSel}
                  onClick={() => pick(ins.id)}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduce ? 0 : i * 0.04, duration: 0.24, ease: EASE }}
                  className="w-full rounded-[15px] p-3 text-left transition-[background,border-color,box-shadow] duration-200 active:scale-[0.99]"
                  style={{
                    background: isSel ? t.bg : obsidianInk.panel,
                    border: `1px solid ${isSel ? t.border : obsidianInk.panelBorder}`,
                    boxShadow: isSel ? obsidianInk.panelSheen : 'none',
                  }}>
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
                      style={enamelFill(t.enamel)}>
                      <t.Icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[12.5px] font-[760] leading-tight" style={{ color: obsidianInk.primary }}>
                          {ins.title}
                        </p>
                        {/* Urgency in words as well as colour — colour alone is
                            not a signal for everyone. */}
                        <span className="shrink-0 rounded-full px-1.5 py-[1px] text-[12px] font-[800] uppercase tracking-wide"
                          style={{ background: t.bg, color: t.fg, border: `1px solid ${t.border}` }}>
                          {t.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] font-[500] leading-snug" style={{ color: obsidianInk.soft }}>
                        {ins.detail}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-[800] tabular-nums"
                      style={{ background: t.bg, color: t.fg, border: `1px solid ${t.border}` }} aria-label={`${ins.count} affected`}>
                      {ins.count}
                    </span>
                  </div>
                </m.button>
              );
            })}
          </div>

          {opsFailed && (
            <p className="mt-2.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-[650] leading-snug"
              style={{ background: obsidianTones.warning.bg, color: obsidianTones.warning.fg, border: `1px solid ${obsidianTones.warning.border}` }}>
              Renewals and dues could not be checked, so this list may be incomplete.
            </p>
          )}

          {/* Suggested action */}
          {selected && (
            <m.div
              key={selected.id}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, ease: EASE }}
              className="mt-4 rounded-[16px] p-3"
              style={obsidianPanel}>
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <p className="text-[12px] font-[800] uppercase tracking-[0.1em]" style={{ color: obsidianInk.soft }}>
                  Suggested action
                </p>
                {targets.length > 0 && (
                  <span className="text-[12px] font-[650] tabular-nums" style={{ color: obsidianInk.muted }} aria-live="polite">
                    {remaining > 0 ? `${remaining} of ${targets.length} left` : 'All contacted'}
                  </span>
                )}
              </div>

              {targets.length === 0 ? (
                <>
                  {/* ── Two different silences, and they are not the same ──
                      An insight with NO contacts has not looked at anybody:
                      `inactive` is arithmetic on a COUNT(*), so there is no
                      list here to hold a number. Saying "no mobile number on
                      file" for that case states, as fact, something nothing
                      has checked — and sends a trainer hunting for numbers
                      that are already on the record.

                      An insight WITH contacts, none of them reachable, has
                      genuinely looked and found nothing. Only that one has
                      earned the original sentence. */}
                  <p className="mb-2.5 text-[12px] leading-snug" style={{ color: obsidianInk.soft }}>
                    {selected.openHint ?? (selected.contacts.length === 0
                      ? 'Not loaded here — open the list to see who they are.'
                      : 'No mobile number on file for these clients.')}
                  </p>
                  <button type="button" onClick={() => router.push(selected.href)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-[12.5px] font-[750] transition active:scale-[0.98]"
                    style={{ background: obsidianTones.info.bg, color: obsidianTones.info.fg, border: `1px solid ${obsidianTones.info.border}` }}>
                    {selected.openLabel ?? 'Open the list'} <ChevronRight size={14} />
                  </button>
                </>
              ) : (
                <>
                  <p className="mb-2.5 truncate text-[12px] font-[600]" style={{ color: obsidianInk.soft }}>
                    {remaining > 0 ? <>Next: <span style={{ color: obsidianInk.highlight }}>{next?.name}</span></> : 'Everyone on this list has been contacted.'}
                  </p>
                  {/* h-11 = 44px: the minimum a thumb can hit reliably. */}
                  {confirming ? (
                    <div role="group" aria-label="Confirm contact" className="rounded-[12px] p-2"
                      style={{ background: obsidianInk.secondary, border: `1px solid ${obsidianInk.panelBorder}` }}>
                      <p className="text-[12px] font-[650]" style={{ color: obsidianInk.primary }}>
                        Did you contact {next?.name}?
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={confirmContact}
                          className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[780] text-white transition active:scale-[0.98]"
                          style={aiAction}>
                          Yes, next
                        </button>
                        <button type="button" onClick={() => setConfirming(false)}
                          className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[750] transition active:scale-[0.98]"
                          style={{ background: obsidianInk.chip, border: `1px solid ${obsidianInk.chipBorder}`, color: obsidianInk.soft }}>
                          Not yet
                        </button>
                      </div>
                    </div>
                  ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => act('whatsapp')} disabled={remaining === 0}
                      aria-label={next ? `Send WhatsApp to ${next.name}` : 'Send WhatsApp'}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] text-[12.5px] font-[780] text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                      style={{ ...greenAction, boxShadow: remaining === 0 ? 'none' : greenAction.boxShadow }}>
                      <MessageCircle size={15} /> Send WhatsApp
                    </button>
                    <button type="button" onClick={() => act('call')} disabled={remaining === 0}
                      aria-label={next ? `Call ${next.name}` : 'Call clients'}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] text-[12.5px] font-[780] text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                      style={{ ...aiAction, boxShadow: remaining === 0 ? 'none' : aiAction.boxShadow }}>
                      <Phone size={15} /> Call Clients
                    </button>
                  </div>
                  )}
                </>
              )}
            </m.div>
          )}
        </>
      )}
      </div>
    </div>
  );
}
