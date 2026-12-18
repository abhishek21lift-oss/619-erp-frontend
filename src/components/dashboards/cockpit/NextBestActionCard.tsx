'use client';
// The cockpit's "do this now" card.
//
// It promotes the first insight out of the same prioritisation the AI Coach
// board uses (lib/coach-insights), with the action the board keeps one tap
// deep — message the next contact — and one link into the list behind it. Two
// controls, not three: a WhatsApp button, a call button and a list link all
// competed for the same thumb, and the call was redundant for any client the
// WhatsApp button could already reach. The board below renders with
// `excludeTop`, so the same insight is never on screen twice.
//
// The insight list is derived from data the dashboard has already fetched —
// no request of its own, and the ordering stays in the testable pure module
// rather than being re-judged here.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle, ChevronRight, Clock, MessageCircle, Sparkles,
} from 'lucide-react';
import {
  buildCoachInsights, reachable, whatsappLink,
  type CoachBirthday, type CoachReview, type Urgency,
} from '@/lib/coach-insights';
import { palette } from '@/lib/palette';
import {
  obsidianSurface, iridescentBorder, obsidianInk, obsidianTones, obsidianPanel,
  aiAction, greenAction, enamelFill, type EnamelTone,
} from '@/components/dashboards/pastelTheme';
import type { DashData, OpsData } from '@/components/dashboards/PtOsDashboard';

const TONE: Record<Urgency, { fg: string; bg: string; border: string; label: string; enamel: EnamelTone; Icon: typeof AlertTriangle }> = {
  critical: { ...obsidianTones.critical, Icon: AlertTriangle },
  warning: { ...obsidianTones.warning, Icon: Clock },
  info: { ...obsidianTones.info, Icon: Sparkles },
};

export default function NextBestActionCard({ d, ops, birthdays, studioName, reviews = [] }: {
  d: DashData;
  ops: OpsData | null;
  birthdays: CoachBirthday[];
  studioName: string;
  /** Submitted member workouts the trainer still has to review. */
  reviews?: CoachReview[];
}) {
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

  const top = insights[0] ?? null;
  const targets = useMemo(() => (top ? reachable(top.contacts) : []), [top]);

  // Which contact the next tap reaches — same cursor idea as the board, so
  // two consecutive sends never hit the same person twice. It is keyed to the
  // cohort itself: the dashboard refetches every 60s, and a list that gained
  // or lost a client must start over rather than resume — or worse, read as
  // "everyone contacted" against people the trainer never messaged. A stale
  // key simply derives back to the first contact; nothing claims progress it
  // cannot prove.
  const cohortKey = targets.map((c) => c.id).join('|');
  const [sent, setSent] = useState({ key: cohortKey, cursor: 0 });
  // Opening WhatsApp or the dialer is not proof anything was sent. The card
  // asks before moving the cursor, so a backed-out message never counts as
  // "contacted" and the next client is not skipped.
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const confirming = confirmFor === cohortKey;
  const cursor = sent.key === cohortKey ? sent.cursor : 0;

  const next = targets[Math.min(cursor, Math.max(targets.length - 1, 0))] ?? null;
  const remaining = Math.max(targets.length - cursor, 0);

  if (!top) return null;

  const t = TONE[top.urgency];
  const whatsapp = next ? whatsappLink(next, top.message(next.name)) : null;
  const advance = () => setSent((s) => (
    s.key === cohortKey
      ? { ...s, cursor: Math.min(s.cursor + 1, targets.length) }
      : { key: cohortKey, cursor: 1 }
  ));

  const primary = {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    height: 44, flex: 1, borderRadius: 12, fontSize: 12.5, fontWeight: 780,
    color: palette.gray[0], textDecoration: 'none',
  } as const;

  return (
    <section className="relative overflow-hidden rounded-[20px] p-4 sm:rounded-[24px] sm:p-5"
      aria-label="Do this next" style={obsidianSurface}>
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" style={iridescentBorder} />

      <div className="relative">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
            style={enamelFill(t.enamel)}>
            <t.Icon size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-[800] tracking-[-0.015em] sm:text-[16px]" style={{ color: obsidianInk.primary }}>
              Do this next
            </h3>
          </div>
          {/* Urgency in words as well as colour. */}
          <span className="shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-[800]"
            style={{ background: t.bg, color: t.fg, border: `1px solid ${t.border}` }}>
            {t.label}
          </span>
        </div>

        <p className="text-[17px] font-[820] leading-tight tracking-[-0.02em]" style={{ color: obsidianInk.primary }}>
          {top.title}
        </p>
        <p className="mt-1 text-[12.5px] leading-snug" style={{ color: obsidianInk.soft }}>
          {top.detail}
        </p>

        <div className="mt-4">
          {next ? (
            <>
              <p role="status" className="mb-2.5 truncate text-[11.5px] font-[600]" style={{ color: obsidianInk.soft }}>
                {remaining > 0
                  ? <>Next: <span style={{ color: obsidianInk.highlight }}>{next.name}</span> · {remaining} of {targets.length} left</>
                  : 'Everyone on this list has been contacted.'}
              </p>
              {confirming ? (
                <div role="group" aria-label="Confirm contact" className="rounded-[12px] p-2.5" style={obsidianPanel}>
                  <p className="text-[11.5px] font-[650]" style={{ color: obsidianInk.primary }}>
                    Did you contact {next.name}?
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => { advance(); setConfirmFor(null); }}
                      className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[780] text-white transition active:scale-[0.98]"
                      style={aiAction}>
                      Yes, next
                    </button>
                    <button type="button" onClick={() => setConfirmFor(null)}
                      className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[750] transition active:scale-[0.98]"
                      style={{ background: obsidianInk.chip, border: `1px solid ${obsidianInk.chipBorder}`, color: obsidianInk.soft }}>
                      Not yet
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  {whatsapp && remaining > 0 && (
                    <a href={whatsapp} target="_blank" rel="noopener noreferrer"
                      onClick={() => setConfirmFor(cohortKey)}
                      aria-label={`Send WhatsApp to ${next.name}`}
                      className="transition active:scale-[0.98]"
                      style={{ ...primary, ...greenAction }}>
                      <MessageCircle size={15} /> Send WhatsApp
                    </a>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="mb-2.5 text-[11.5px] leading-snug" style={{ color: obsidianInk.soft }}>
              {top.openHint ?? (top.contacts.length === 0
                ? 'No individual contacts for this one — open the list to see who is behind it.'
                : 'No reachable mobile on file for these clients — open the list to see who they are.')}
            </p>
          )}

          <Link href={top.href}
            className="mt-2.5 flex h-11 items-center justify-center gap-1.5 rounded-[12px] text-[12.5px] font-[750] transition active:scale-[0.98]"
            style={aiAction}>
            {top.openLabel ?? (top.id === 'unbooked' ? 'Book a session' : 'Open list')} <ChevronRight size={14} />
          </Link>
        </div>
      </div>
    </section>
  );
}
