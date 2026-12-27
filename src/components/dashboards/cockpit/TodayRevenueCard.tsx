'use client';

// Today's Revenue: what came in today and what is still owed, as one split
// bar. Kept out of PtOsDashboard.tsx so the home screen composes cards.

import { m, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, IndianRupee } from 'lucide-react';
import { calm } from '@/components/dashboards/pastelTheme';
import type { DashData } from '@/components/dashboards/PtOsDashboard';
import { CountUp, EASE, Glass, fmtINR } from './dashboardShared';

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

  // Zero revenue does not need a chart to say zero. Keep the read and the
  // link, drop the empty panel.
  if (!loading && collected === 0 && pending === 0) {
    return (
      <Link href="/finance/collected-payments"
        className="block rounded-[18px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:rounded-[20px]"
        style={{ outlineColor: calm.rose }}>
        <Glass className="flex items-center gap-3 px-[15px] pt-[13px] pb-[15px] sm:px-[18px] sm:pt-[15px] sm:pb-[17px]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
            style={{ background: calm.roseSoft, color: calm.rose }}>
            <IndianRupee size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>Today&apos;s revenue</h3>
            <p className="mt-0.5 text-[12px] font-[500]" style={{ color: calm.muted }}>
              No payments today · nothing pending.
            </p>
          </div>
          <ChevronRight size={16} aria-hidden style={{ color: calm.muted }} />
        </Glass>
      </Link>
    );
  }

  return (
    // The whole card opens today's payments; the two stats override that with
    // their own destinations. A div rather than a button so the links are not
    // anchors inside a button.
    <Glass
      className="cursor-pointer px-[15px] pt-[13px] pb-[15px] sm:px-[18px] sm:pt-[15px] sm:pb-[17px]"
      onClick={() => router.push('/finance/collected-payments')}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>Today&apos;s revenue</h3>
          {loading && <p className="mt-0.5 text-[12px]" style={{ color: calm.muted }}>Refreshing…</p>}
        </div>
        {overdue > 0 && (
          <Link href="/finance/dues" onClick={(e) => e.stopPropagation()}
            className="inline-flex shrink-0 items-center gap-1 text-[12px] font-[650]"
            style={{ color: calm.red }}>
            {overdue} overdue <ChevronRight size={12} aria-hidden />
          </Link>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Link href="/finance/collected-payments" onClick={(e) => e.stopPropagation()}
          className="block min-w-0 rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ outlineColor: calm.rose }}>
          <span className="block text-[12px] font-[600]" style={{ color: calm.ink2 }}>Collected</span>
          <p className="mt-1 truncate text-[25px] font-[760] leading-[1.1] tracking-[-0.03em] tabular-nums"
            style={{ color: calm.ink }}>
            <CountUp value={collected} format={fmtINR} reduce={reduce} />
          </p>
          <p className="mt-[3px] text-[12px]" style={{ color: calm.muted }}>
            {payments > 0 ? `${payments} payment${payments === 1 ? '' : 's'}` : 'nothing yet today'}
          </p>
        </Link>
        <Link href="/finance/dues" onClick={(e) => e.stopPropagation()}
          className="block min-w-0 rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ outlineColor: calm.rose }}>
          <span className="block text-[12px] font-[600]" style={{ color: calm.ink2 }}>Pending</span>
          <p className="mt-1 truncate text-[25px] font-[760] leading-[1.1] tracking-[-0.03em] tabular-nums"
            style={{ color: calm.amber }}>
            <CountUp value={pending} format={fmtINR} reduce={reduce} />
          </p>
          <p className="mt-[3px] text-[12px]" style={{ color: calm.muted }}>
            {owing > 0 ? `${owing} member${owing === 1 ? '' : 's'}` : 'all balances clear'}
          </p>
        </Link>
      </div>

      {total > 0 && (
        <div className="mt-[13px] h-[7px] w-full overflow-hidden rounded-full" style={{ background: calm.revTrack }}>
          <div className="flex h-full w-full gap-[2px]">
            <m.div
              className="h-full rounded-full"
              style={{ background: calm.rose }}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: reduce ? 0 : 0.8, ease: EASE }} />
            <m.div
              className="h-full flex-1 rounded-full"
              style={{ background: calm.revPending }}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : 0.5, ease: EASE, delay: 0.25 }} />
          </div>
        </div>
      )}

      <div className="mt-[9px] flex items-center justify-between gap-2 text-[12px] tabular-nums"
        style={{ color: calm.muted }}>
        <span>{fmtINR(total)} in play</span>
        <span>{Math.round(pct)}% collected</span>
      </div>
    </Glass>
  );
}
