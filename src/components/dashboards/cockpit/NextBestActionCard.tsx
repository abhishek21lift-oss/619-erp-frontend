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
import {
  calm, ghostAction, primaryAction, tileSurface,
} from '@/components/dashboards/pastelTheme';
import type { DashData, OpsData } from '@/components/dashboards/PtOsDashboard';

const TONE: Record<Urgency, { fg: string; bg: string; border: string; label: string; Icon: typeof AlertTriangle }> = {
  critical: {
    fg: calm.red, bg: calm.redSoft,
    border: `color-mix(in srgb, ${calm.red} 18%, transparent)`,
    label: 'Urgent', Icon: AlertTriangle,
  },
  warning: {
    fg: calm.amber, bg: calm.amberSoft, border: calm.amberLine,
    label: 'Soon', Icon: Clock,
  },
  info: {
    fg: calm.ink2, bg: calm.neutralChip, border: calm.line,
    label: 'Nice to do', Icon: Sparkles,
  },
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
  const listLabel = top.openLabel ?? (top.id === 'unbooked' ? 'Book a session' : 'Open list');

  return (
    <section className="relative overflow-hidden rounded-[18px] px-[15px] pt-[14px] pb-4 sm:rounded-[20px] sm:px-[18px] sm:pt-4 sm:pb-[18px]"
      aria-label="Do this next" style={tileSurface()}>
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] sm:h-[34px] sm:w-[34px] sm:rounded-[11px]"
          style={{ background: calm.roseSoft, color: calm.rose }}>
          <t.Icon size={16} className="sm:h-[17px] sm:w-[17px]" />
        </span>
        <h3 className="min-w-0 flex-1 text-[15px] font-[650] tracking-[-0.01em] sm:text-[14px]" style={{ color: calm.ink }}>
          Do this next
        </h3>
        {/* Urgency in words as well as colour. */}
        <span className="ml-auto inline-flex h-[22px] shrink-0 items-center rounded-full px-[9px] text-[12px] font-[650]"
          style={{ background: t.bg, color: t.fg, border: `1px solid ${t.border}` }}>
          {t.label}
        </span>
      </div>

      <p className="mt-[10px] text-[18px] font-[720] leading-snug tracking-[-0.02em] sm:mt-3 sm:text-[20px]"
        style={{ color: calm.ink }}>
        {top.title}
      </p>
      <p className="mt-[5px] text-[12.5px] leading-snug sm:text-[13px]" style={{ color: calm.ink2 }}>
        {top.detail}
      </p>

      <div className="mt-3 sm:mt-[14px]">
        {next ? (
          <>
            <p role="status" className="mb-2.5 truncate text-[12px] font-[600]" style={{ color: calm.ink2 }}>
              {remaining > 0
                ? <>Next: <span style={{ color: calm.roseDeep, fontWeight: 650 }}>{next.name}</span> · {remaining} of {targets.length} left</>
                : 'Everyone on this list has been contacted.'}
            </p>
            {confirming ? (
              <div role="group" aria-label="Confirm contact" className="rounded-[12px] border p-2.5"
                style={{ background: calm.roseSofter, borderColor: calm.line }}>
                <p className="text-[12px] font-[650]" style={{ color: calm.ink }}>
                  Did you contact {next.name}?
                </p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => { advance(); setConfirmFor(null); }}
                    className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[650] transition active:scale-[0.98]"
                    style={primaryAction}>
                    Yes, next
                  </button>
                  <button type="button" onClick={() => setConfirmFor(null)}
                    className="flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] text-[12.5px] font-[650] transition active:scale-[0.98]"
                    style={ghostAction}>
                    Not yet
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-[9px]">
                {whatsapp && remaining > 0 && (
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer"
                    onClick={() => setConfirmFor(cohortKey)}
                    aria-label={`Send WhatsApp to ${next.name}`}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-[650] transition active:scale-[0.98]"
                    style={primaryAction}>
                    <MessageCircle size={14} /> Send WhatsApp
                  </a>
                )}
                <Link href={top.href}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-[650] transition active:scale-[0.98]"
                  style={ghostAction}>
                  {listLabel} <ChevronRight size={12} />
                </Link>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-[12px] leading-snug" style={{ color: calm.ink2 }}>
              {top.openHint ?? (top.contacts.length === 0
                ? 'No individual contacts for this one — open the list to see who is behind it.'
                : 'No reachable mobile on file for these clients — open the list to see who they are.')}
            </p>
            <Link href={top.href}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-[650] transition active:scale-[0.98]"
              style={ghostAction}>
              {listLabel} <ChevronRight size={12} />
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
