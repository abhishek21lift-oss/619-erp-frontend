'use client';

// The dashboard's Renewals Due card. Kept out of PtOsDashboard.tsx so the
// home screen composes cockpit cards instead of owning every detail.

import Link from 'next/link';
import { m } from 'framer-motion';
import { AlertTriangle, CalendarClock, CheckCircle2, MessageCircle, Phone } from 'lucide-react';
import ClientAvatar from '@/components/pt-os/ClientAvatar';
import { palette, rgba } from '@/lib/palette';
import { telLink, whatsappLink } from '@/lib/coach-insights';
import {
  pastel as vivid, enamelFill, softIcon, chipSurface, wellSurface, type EnamelTone,
} from '@/components/dashboards/pastelTheme';
import type { OpsData } from '@/components/dashboards/PtOsDashboard';
import { Glass, Skel } from './dashboardShared';

const C = {
  primary: vivid.ink,
  danger: palette.red[600],
  warningText: palette.amber[700],
  ink: vivid.ink,
  muted: vivid.muted,
};

function fmtCompact(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  if (v >= 1e7) return '₹' + (v / 1e7).toFixed(2).replace(/\.00$/, '') + 'Cr';
  if (v >= 1e5) return '₹' + (v / 1e5).toFixed(2).replace(/\.00$/, '') + 'L';
  if (v >= 1e3) return '₹' + (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

export default function RenewalsDueCard({ ops, loading, failed, onRetry }: {
  ops: OpsData | null | undefined; loading: boolean;
  /** The ops read itself failed and there is no earlier answer to show. */
  failed?: boolean; onRetry?: () => void;
}) {
  const renewals = ops?.renewals_due ?? [];
  if (failed) {
    return (
      <Glass className="flex items-center gap-3 px-4 py-3.5" wash={vivid.orange}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
          style={enamelFill('amber')}>
          <AlertTriangle size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-[820] tracking-[-0.015em]" style={{ color: C.ink }}>Renewals Due</h3>
          <p className="mt-0.5 text-[12px] font-[600]" style={{ color: C.ink }}>
            Renewals didn&apos;t load — don&apos;t assume none are due.
          </p>
        </div>
        {onRetry && (
          <button type="button" onClick={onRetry}
            className="inline-flex h-9 shrink-0 items-center rounded-full px-3 text-[12px] font-[750] transition active:scale-[0.98]"
            style={{ ...chipSurface, color: vivid.amberInk }}>
            Try again
          </button>
        )}
      </Glass>
    );
  }
  // Same rule as the AI Coach row: an empty list is one line, not a panel.
  if (!loading && renewals.length === 0) {
    return (
      <Glass className="flex items-center gap-3 px-4 py-3.5" wash={vivid.greenDeep}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
          style={enamelFill('green')}>
          <CheckCircle2 size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-[820] tracking-[-0.015em]" style={{ color: C.ink }}>Renewals Due</h3>
          <p className="mt-0.5 text-[12px] font-[600]" style={{ color: C.muted }}>None in the next 7 days.</p>
        </div>
      </Glass>
    );
  }
  return (
    <Glass className="p-4 sm:p-5 flex flex-col" wash={vivid.orange}>
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-[15px] shrink-0"
            style={enamelFill('amber')}>
            <CalendarClock size={19} />
          </span>
          <div>
            <h3 className="text-[17px] sm:text-[18px] font-[840] tracking-[-0.025em]" style={{ color: C.ink }}>Renewals Due</h3>
            <p className="text-[12px] font-[500]" style={{ color: C.muted }}>Next 7 days</p>
          </div>
        </div>
        {renewals.length > 0 && (
          <span className="rounded-full px-2.5 py-1 text-[12px] font-[800]"
            style={softIcon(vivid.orange, vivid.amberInk)}>{renewals.length}</span>
        )}
      </div>

      {loading && !ops && <div className="space-y-2">{[1,2,3].map(i=><div key={i} className="rounded-[14px] p-2.5" style={wellSurface}><Skel h="h-3" w="w-28" /></div>)}</div>}

      {renewals.length > 0 && (
        <div className="space-y-2" style={{ maxHeight: 280, overflowY: 'auto' }}>
          {renewals.map((r, i) => {
            const urgent = r.days_left <= 2;
            const color = urgent ? C.danger : r.days_left <= 5 ? C.warningText : C.primary;
            // One tap to the client, one to the conversation. A renewal list
            // that only opens a profile makes the trainer take three taps for
            // the thing the list is for.
            const contact = { id: r.id, name: r.name, mobile: r.mobile };
            const tel = telLink(contact);
            const wa = whatsappLink(contact,
              `Hi ${r.name.split(' ')[0]} — your PT package is due for renewal ${
                r.days_left === 0 ? 'today' : `in ${r.days_left} day${r.days_left === 1 ? '' : 's'}`
              }. Shall we plan the next block?`);
            const tone: EnamelTone = urgent ? 'rose' : r.days_left <= 5 ? 'amber' : 'blue';
            return (
              <m.div key={r.id}
                initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className="flex items-center gap-1.5 rounded-[16px] p-2.5"
                style={{ ...wellSurface, border: `1px solid color-mix(in srgb, ${color} 12.16%, transparent)` }}>
                <Link href={`/pt-os/clients/${r.id}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[12px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ outlineColor: color }}>
                  <ClientAvatar
                    name={r.name}
                    photoUrl={r.photo_url}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] text-[12px] font-[820] text-white"
                    style={enamelFill(tone)} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-[720] truncate" style={{ color: C.ink }}>{r.name}</p>
                    <p className="text-[12px] font-[500] truncate" style={{ color: C.muted }}>
                      {r.trainer_name ?? '—'} · {r.package_type ?? 'PT'}
                    </p>
                  </div>
                </Link>
                <div className="flex flex-col items-end shrink-0">
                  <span className="text-[12px] font-[800] tabular-nums" style={{ color }}>
                    {r.days_left === 0 ? 'Today!' : `${r.days_left}d`}
                  </span>
                  {r.balance_amount > 0 && (
                    <span className="text-[12px] font-[640]" style={{ color: C.danger }}>{fmtCompact(r.balance_amount)} due</span>
                  )}
                </div>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer"
                    aria-label={`WhatsApp ${r.name} about renewal`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-[0.96]"
                    style={{ background: rgba(palette.emerald[500], 0.12), color: 'var(--success-text)' }}>
                    <MessageCircle size={16} aria-hidden />
                  </a>
                )}
                {tel && (
                  <a href={tel}
                    aria-label={`Call ${r.name} about renewal`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-[0.96]"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                    <Phone size={15} aria-hidden />
                  </a>
                )}
              </m.div>
            );
          })}
        </div>
      )}
    </Glass>
  );
}
