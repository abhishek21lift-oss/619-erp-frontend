'use client';

// The dashboard's Renewals Due card. Kept out of PtOsDashboard.tsx so the
// home screen composes cockpit cards instead of owning every detail.

import Link from 'next/link';
import { m } from 'framer-motion';
import { AlertTriangle, CheckCircle2, ChevronRight, MessageCircle, Phone } from 'lucide-react';
import ClientAvatar from '@/components/pt-os/ClientAvatar';
import { telLink, whatsappLink } from '@/lib/coach-insights';
import { calm } from '@/components/dashboards/pastelTheme';
import type { OpsData } from '@/components/dashboards/PtOsDashboard';
import { Glass, Skel } from './dashboardShared';

function fmtCompact(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  if (v >= 1e7) return '₹' + (v / 1e7).toFixed(2).replace(/\.00$/, '') + 'Cr';
  if (v >= 1e5) return '₹' + (v / 1e5).toFixed(2).replace(/\.00$/, '') + 'L';
  if (v >= 1e3) return '₹' + (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

const TINTS = [
  { bg: calm.avatarRoseBg, fg: calm.avatarRoseInk },
  { bg: calm.avatarSandBg, fg: calm.avatarSandInk },
  { bg: calm.avatarGreenBg, fg: calm.avatarGreenInk },
];

function tintFor(name: string, index: number) {
  const seed = [...name].reduce((n, ch) => n + ch.charCodeAt(0), index);
  return TINTS[seed % TINTS.length];
}

export default function RenewalsDueCard({ ops, loading, failed, onRetry }: {
  ops: OpsData | null | undefined; loading: boolean;
  /** The ops read itself failed and there is no earlier answer to show. */
  failed?: boolean; onRetry?: () => void;
}) {
  const renewals = ops?.renewals_due ?? [];
  if (failed) {
    return (
      <Glass className="flex items-center gap-3 px-[15px] py-3.5 sm:px-[18px]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
          style={{ background: calm.amberSoft, color: calm.amber, border: `1px solid ${calm.amberLine}` }}>
          <AlertTriangle size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>Renewals due</h3>
          <p className="mt-0.5 text-[12px] font-[500]" style={{ color: calm.ink2 }}>
            Renewals didn&apos;t load — don&apos;t assume none are due.
          </p>
        </div>
        {onRetry && (
          <button type="button" onClick={onRetry}
            className="inline-flex h-11 shrink-0 items-center rounded-full border px-3.5 text-[12px] font-[650] transition active:scale-[0.98]"
            style={{ background: calm.card, borderColor: calm.line, color: calm.roseDeep }}>
            Try again
          </button>
        )}
      </Glass>
    );
  }
  // Same rule as the AI Coach row: an empty list is one line, not a panel.
  if (!loading && renewals.length === 0) {
    return (
      <Glass className="flex items-center gap-3 px-[15px] py-3.5 sm:px-[18px]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
          style={{ background: calm.mintSoft, color: calm.mint }}>
          <CheckCircle2 size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>Renewals due</h3>
          <p className="mt-0.5 text-[12px] font-[500]" style={{ color: calm.muted }}>None in the next 7 days.</p>
        </div>
      </Glass>
    );
  }
  return (
    <Glass className="overflow-hidden px-[15px] pt-[13px] pb-[5px] sm:px-[18px] sm:pt-[15px] sm:pb-[6px]">
      <div className="flex items-center justify-between gap-2 pb-2">
        <h3 className="text-[15px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>Renewals due</h3>
        {renewals.length > 0 && (
          <Link href="/insights/renewal"
            className="inline-flex items-center gap-1 text-[12px] font-[650]"
            style={{ color: calm.amber }}>
            {renewals.length} in next 7 days <ChevronRight size={12} aria-hidden />
          </Link>
        )}
      </div>

      {loading && !ops && (
        <div className="space-y-2 pb-2">
          {[1, 2, 3].map((i) => <div key={i} className="py-2"><Skel h="h-4" w="w-40" /></div>)}
        </div>
      )}

      {renewals.length > 0 && (
        <div style={{ maxHeight: 280, overflowY: 'auto' }}>
          {renewals.map((r, i) => {
            const urgent = r.days_left <= 2;
            const tint = tintFor(r.name, i);
            // One tap to the client, one to the conversation. A renewal list
            // that only opens a profile makes the trainer take three taps for
            // the thing the list is for.
            const contact = { id: r.id, name: r.name, mobile: r.mobile };
            const tel = telLink(contact);
            const wa = whatsappLink(contact,
              `Hi ${r.name.split(' ')[0]} — your PT package is due for renewal ${
                r.days_left === 0 ? 'today' : `in ${r.days_left} day${r.days_left === 1 ? '' : 's'}`
              }. Shall we plan the next block?`);
            return (
              <m.div key={r.id}
                initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className="flex items-center gap-[11px] border-t py-[10px]"
                style={{ borderTopColor: calm.line2 }}>
                <Link href={`/pt-os/clients/${r.id}`}
                  className="flex min-w-0 flex-1 items-center gap-[11px] rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ outlineColor: calm.rose }}>
                  <ClientAvatar
                    name={r.name}
                    photoUrl={r.photo_url}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-[700]"
                    style={{ background: tint.bg, color: tint.fg }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-[650]" style={{ color: calm.ink }}>{r.name}</p>
                    <p className="mt-0.5 truncate text-[12px] font-[500]" style={{ color: calm.muted }}>
                      {r.trainer_name ?? '—'} · {r.package_type ?? 'PT'}
                    </p>
                  </div>
                </Link>
                <div className="flex shrink-0 flex-col items-end text-right">
                  <span className="text-[12px] font-[650] tabular-nums"
                    style={{ color: urgent ? calm.red : calm.amber }}>
                    {r.days_left === 0 ? 'Today!' : `${r.days_left}d left`}
                  </span>
                  {r.balance_amount > 0 && (
                    <span className="mt-0.5 text-[12.5px] font-[700] tabular-nums" style={{ color: calm.ink }}>
                      {fmtCompact(r.balance_amount)} due
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {wa && (
                    <a href={wa} target="_blank" rel="noopener noreferrer"
                      aria-label={`WhatsApp ${r.name} about renewal`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition active:scale-[0.96]"
                      style={{ background: calm.card, borderColor: calm.line, color: calm.avatarRoseInk }}>
                      <MessageCircle size={15} aria-hidden />
                    </a>
                  )}
                  {tel && (
                    <a href={tel}
                      aria-label={`Call ${r.name} about renewal`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition active:scale-[0.96]"
                      style={{ background: calm.card, borderColor: calm.line, color: calm.avatarRoseInk }}>
                      <Phone size={15} aria-hidden />
                    </a>
                  )}
                </div>
              </m.div>
            );
          })}
        </div>
      )}
    </Glass>
  );
}
