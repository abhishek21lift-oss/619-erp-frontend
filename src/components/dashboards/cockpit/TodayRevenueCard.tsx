'use client';

// Today's Revenue: what came in today and what is still owed, as two bars on
// one scale. Kept out of PtOsDashboard.tsx so the home screen composes cards.

import { m, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Clock, IndianRupee, Wallet } from 'lucide-react';
import { palette } from '@/lib/palette';
import {
  pastel as vivid, enamelFill, moneyBarSurface, revenueInk, revenueSurface,
} from '@/components/dashboards/pastelTheme';
import type { DashData } from '@/components/dashboards/PtOsDashboard';
import { C, CountUp, EASE, Glass, fmtINR } from './dashboardShared';

// ─── Section 5 — Today's Revenue ───────────────────────────────────────────────
//
// This was "Revenue Intelligence": four tiles reading This Month, Projected
// Next, Avg / Client and 6M Collected, with a linear-regression forecast on the
// second one. All true, none of it answerable. You could look at it for a
// minute and still not know whether to pick up the phone.
//
// The question a studio owner actually opens the dashboard with is smaller and
// has a deadline: how much came in today, how much is still out there, and who
// do I call. So the card carries two numbers and a way to act on each.
//
// ── On what "Pending" means ────────────────────────────────────────────────
//
// Total unpaid balance across every client, not "instalments dated today".
// There is no per-day due date in this schema — a balance is simply owed — so
// a figure claiming to be "due today" would be invented. The sub-label says
// how many people it is spread across, which is what makes it actionable, and
// the overdue count is called out separately because "owes you money" and
// "owes you money and their package has already ended" are different
// conversations.
//
// ── Why the numbers count up ───────────────────────────────────────────────
//
// Not decoration: this card re-fetches while you are looking at it, and a
// figure that changes by jumping is a figure you might not notice changed.


/**
 * One of the two money figures. A button, because both of them go somewhere:
 * collected opens the payments that made it up, pending opens the people it is
 * owed by.
 *
 * ── Why this is a bar and not a ring ──────────────────────────────────────
 *
 * These two are parts of one whole — collected and pending are today's money,
 * split. Two separate donuts is the worst available form for that: a reader
 * has to compare two arc lengths, on two different circles, in two different
 * hues, to work out a ratio that a single line answers at a glance. Arc
 * length is the hardest magnitude judgement there is; length along a common
 * baseline is the easiest.
 *
 * So each figure gets a bar on the same scale, one under the other, and the
 * card carries the split itself as a single stacked line beneath them. Same
 * numbers, same links, three lengths a reader can actually compare.
 */
function RevenueBar({
  icon, label, value, sub, tone, pct, onClick, reduce, delay,
}: {
  icon: React.ReactNode; label: string; value: number; sub: string;
  tone: 'green' | 'amber'; pct: number; onClick: () => void; reduce: boolean; delay: number;
}) {
  const width = Math.max(0, Math.min(100, pct));
  const toneInk = tone === 'green' ? vivid.greenDeep : vivid.amberInk;
  const toneLight = tone === 'green' ? vivid.green : vivid.orange;
  return (
    <m.button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35, ease: EASE }}
      className="group flex flex-1 flex-col gap-2 rounded-[16px] p-3.5 text-left transition-transform active:scale-[0.985]"
      style={moneyBarSurface(tone)}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-white"
          style={enamelFill(tone)}>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <span className="text-[12px] font-[800] uppercase tracking-[0.09em]" style={{ color: C.muted }}>
            {label}
          </span>
          {/* The number is the point of the card, so it gets the size — in ink,
              so it is readable rather than tinted to match its own bar. */}
          <p className="mt-0.5 truncate text-[19px] font-[880] leading-none tracking-[-0.03em] tabular-nums sm:text-[21px]"
            style={{ color: C.ink }}>
            <CountUp value={value} format={fmtINR} reduce={reduce} />
          </p>
        </div>
        <span className="shrink-0 text-[12px] font-[800] tabular-nums" style={{ color: C.muted }}>
          {Math.round(width)}%
        </span>
      </div>

      {/* This figure's share of the money in play today, on a track the other
          bar shares — so the two lengths are directly comparable. */}
      <div className="h-[7px] w-full overflow-hidden rounded-full" style={{ background: `color-mix(in srgb, ${toneInk} 14.12%, transparent)` }}>
        <m.div
          className="h-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${toneInk}, ${toneLight})` }}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${width}%` }}
          transition={{ duration: reduce ? 0 : 0.85, ease: EASE, delay }}
        />
      </div>

      <p className="truncate text-[12px] font-[600]" style={{ color: C.muted }}>{sub}</p>
    </m.button>
  );
}

export function TodayRevenue({ d, loading }: { d: DashData; loading: boolean }) {
  const router = useRouter();
  const reduce = useReducedMotion() ?? false;

  const collected = Number(d.today_collected ?? 0);
  const pending = Number(d.total_outstanding ?? 0);
  const owing = Number(d.clients_with_balance ?? 0);
  const overdue = Number(d.overdue_clients ?? 0);
  const payments = Number(d.today_payments ?? 0);

  const total = collected + pending;
  const pct = total > 0 ? (collected / total) * 100 : 0;

  // Zero revenue does not need six rows of bars to say zero. Keep the read
  // and the link, drop the empty panel.
  if (!loading && collected === 0 && pending === 0) {
    return (
      <Link href="/finance/collected-payments"
        className="block rounded-[26px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:rounded-[30px]"
        style={{ outlineColor: palette.emerald[600] }}>
        <Glass className="flex items-center gap-3 px-4 py-3.5" style={revenueSurface}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
            style={enamelFill('green')}>
            <IndianRupee size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-[820] tracking-[-0.015em]" style={{ color: revenueInk.ink }}>Today&apos;s Revenue</h3>
            <p className="mt-0.5 text-[12px] font-[600]" style={{ color: revenueInk.muted }}>
              No payments today · nothing pending.
            </p>
          </div>
          <ChevronRight size={16} aria-hidden style={{ color: revenueInk.muted }} />
        </Glass>
      </Link>
    );
  }

  return (
    // The whole card opens today's payments; the two halves override that with
    // their own destinations. A div rather than a button so the halves are not
    // buttons inside a button.
    <Glass
      className="cursor-pointer p-4 sm:p-5"
      style={revenueSurface}
      onClick={() => router.push('/finance/collected-payments')}
    >
      {/* The header carries the card's colour, so the money below it does not
          have to. A single emerald→amber wash on the rule under the title is
          the same split the bars describe, read as one gesture. */}
      <div className="mb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
              style={enamelFill('green')}>
              <IndianRupee size={16} />
            </span>
            <div>
              <h3 className="text-[17px] font-[840] tracking-[-0.025em] sm:text-[18px]" style={{ color: revenueInk.ink }}>
                Today&apos;s Revenue
              </h3>
              <p className="mt-0.5 text-[12px] font-[550]" style={{ color: revenueInk.muted }}>
                {loading ? 'Refreshing…' : `${payments} payment${payments === 1 ? '' : 's'} today`}
              </p>
            </div>
          </div>
          {overdue > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-[750] uppercase tracking-[0.08em]"
              style={{ background: `color-mix(in srgb, ${palette.red[600]} 12%, transparent)`, color: palette.red[700], boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${palette.red[600]} 22%, transparent)` }}>
              {overdue} overdue
            </span>
          )}
        </div>
        <div className="mt-3 h-[2px] w-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${vivid.greenDeep}, ${vivid.roseDeep}, ${vivid.amberInk}, transparent)` }} />
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <RevenueBar
          icon={<Wallet size={15} />} label="Collected Today" value={collected}
          pct={pct} tone="green"
          sub={payments > 0 ? `across ${payments} payment${payments === 1 ? '' : 's'}` : 'nothing yet today'}
          reduce={reduce} delay={0}
          onClick={() => router.push('/finance/collected-payments')}
        />
        <RevenueBar
          icon={<Clock size={15} />} label="Pending" value={pending}
          pct={total > 0 ? 100 - pct : 0} tone="amber"
          sub={owing > 0 ? `from ${owing} member${owing === 1 ? '' : 's'}` : 'all balances clear'}
          reduce={reduce} delay={0.07}
          onClick={() => router.push('/finance/dues')}
        />
      </div>

      {/* The split itself, as one line.
          Two segments of one whole rather than two bars side by side, with a
          2px gap so the fills never touch and the boundary is a real edge
          rather than a colour change. Hidden when there is nothing at all in
          play, because an empty bar reads as 0% collected rather than as "no
          money today". */}
      {total > 0 && (
        <div className="mt-3.5">
          <div className="flex h-[9px] w-full gap-[2px] overflow-hidden rounded-full">
            <m.div
              className="h-full rounded-full"
              style={{ background: `linear-gradient(90deg, ${palette.emerald[600]}, ${palette.emerald[400]})` }}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: reduce ? 0 : 0.8, ease: EASE }}
            />
            <m.div
              className="h-full flex-1 rounded-full"
              style={{ background: `linear-gradient(90deg, ${palette.amber[300]}, ${palette.amber[500]})` }}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : 0.5, ease: EASE, delay: 0.25 }}
            />
          </div>
          {/* Direct labels rather than a legend box: two series, both named
              right here, so identity never rests on the colour alone. */}
          <div className="mt-2 flex items-center justify-between text-[12px] font-[650]" style={{ color: C.muted }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: palette.emerald[500] }} aria-hidden />
              {Math.round(pct)}% collected
            </span>
            <span className="tabular-nums">{fmtINR(total)} in play</span>
            <span className="inline-flex items-center gap-1.5">
              {Math.round(100 - pct)}% pending
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: palette.amber[500] }} aria-hidden />
            </span>
          </div>
        </div>
      )}

    </Glass>
  );
}
