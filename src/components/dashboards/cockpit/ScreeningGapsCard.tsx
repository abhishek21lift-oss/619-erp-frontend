'use client';

// The screening-gaps card, the quick-action catalogue and its mobile strip.

import { useMemo } from 'react';
import { m } from 'framer-motion';
import Link from 'next/link';
import {
  Accessibility, AlertTriangle, Apple, ChevronRight, Dumbbell, FileSignature, Gauge,
  HeartPulse, MessagesSquare, PersonStanding, ShieldCheck, Sparkles, Target, UserPlus,
} from 'lucide-react';
import ClientAvatar from '@/components/pt-os/ClientAvatar';
import http from '@/lib/http';
import { useAsync } from '@/lib/use-async';
import { gapChips, gapHref, sortGaps, type ScreeningGapsResponse } from '@/lib/screening-gaps';
import {
  pastel as vivid, chipSurface, enamelFill, softIcon, wellSurface, type EnamelTone,
} from '@/components/dashboards/pastelTheme';
import { C, Glass, SectionLabel } from './dashboardShared';

/**
 * The quick actions, in the order a trainer actually works through them: take
 * the client on, clear them to train (consent, PAR-Q), hear their history
 * (the interview, the journey's next step), run the general fitness assessment, agree what they are training FOR, then the remaining,
 * more specific assessments.
 *
 * ONE list, rendered by both the mobile strip and the desktop dock. They were
 * two hand-maintained copies, which is precisely how they drift: adding three
 * actions to the visible mobile list and missing the desktop dock entirely is
 * an easy mistake to make and an easy one to miss in review, since only one of
 * the two is on screen at a time.
 *
 * Icons are deliberately distinct per row. On a phone this is a horizontally
 * scrolling strip under 9.5px labels, where the glyph is what gets recognised
 * at a glance — two rows sharing an icon would be a coin flip.
 *
 * `icon` is the component, not an element, so each surface can size it (the
 * strip uses 16, the dock 17).
 *
 * Both surfaces render these as links, not buttons that push a route: a
 * destination is a link, so it can be opened in a new tab, is prefetched, and
 * is announced as one by a screen reader.
 */
export const QUICK_ACTIONS = [
  { label: 'Add Client',           icon: UserPlus,       href: '/pt-os/new-client',           color: C.primary },
  { label: 'Consent',              icon: FileSignature,  href: '/pt-os/informed-consent',     color: C.primary },
  { label: 'PAR-Q',                icon: ShieldCheck,    href: '/pt-os/parq',                 color: C.primary },
  { label: 'Interview',            icon: MessagesSquare, href: '/pt-os/interview',            color: C.primary },
  { label: 'Fitness',              icon: Gauge,          href: '/pt-os/assessment',           color: C.primary },
  { label: 'Goal',                 icon: Target,         href: '/pt-os/goals',                color: C.primary },
  { label: 'Lifestyle',            icon: HeartPulse,     href: '/pt-os/lifestyle-assessment', color: C.primary },
  { label: 'Nutrition',            icon: Apple,          href: '/pt-os/nutrition-assessment', color: C.primary },
  { label: 'Mobility',             icon: PersonStanding, href: '/pt-os/mobility-assessment',  color: C.primary },
  { label: 'Posture',              icon: Accessibility,  href: '/pt-os/posture-assessment',   color: C.primary },
  { label: 'Strength',             icon: Dumbbell,       href: '/pt-os/strength-tracking',    color: C.primary },
] as const;

// ─── Section 1.5 — Not cleared to train ─────────────────────────────────────
//
// Active clients with no completed consent, an incomplete PAR-Q, or a hard
// stop. The screening gate only blocks a client who has no PT term yet; an
// existing one is trained with a warning that lives on their own pages, so
// a gap was found when someone happened to open the client — or not at all.
//
// It flags, it does not block. Hidden when the list is empty, still loading,
// or failed: it is a prompt, and an alarm about a read that failed would be
// a claim about the studio this card cannot back.
const GAPS_SHOWN = 5;

export function ScreeningGaps() {
  const gaps = useAsync<ScreeningGapsResponse>(
    (signal) => http<ScreeningGapsResponse>('/api/pt-os/screening-gaps', { signal }),
    [],
  );
  const rows = useMemo(() => sortGaps(gaps.data?.data ?? []), [gaps.data]);
  if (gaps.loading || gaps.error || rows.length === 0) return null;
  const total = gaps.data?.total ?? rows.length;
  const blocked = rows.filter((g) => g.block).length;
  const tone = blocked ? C.danger : C.warningText;
  const wash = blocked ? C.danger : C.warning;

  return (
    <section aria-labelledby="screening-gaps-title">
      <SectionLabel icon={<ShieldCheck size={10} />} tone={tone}>Screening</SectionLabel>
      <Glass className="p-4 sm:p-5" wash={wash}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
            style={softIcon(wash, tone)}>
            <AlertTriangle size={17} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="screening-gaps-title" className="text-[15px] font-[820] tracking-[-0.015em]" style={{ color: C.ink }}>
              {total === 1 ? '1 client is not cleared to train' : `${total} clients are not cleared to train`}
            </h3>
            <p className="mt-0.5 text-[12px] leading-[1.5]" style={{ color: C.muted }}>
              {blocked
                ? `${blocked} with a hard stop. Close these before their next session.`
                : 'Missing consent or PAR-Q. Close these before their next session.'}
            </p>
          </div>
        </div>

        <ul className="mt-3 space-y-1.5">
          {rows.slice(0, GAPS_SHOWN).map((g) => (
            <li key={g.client_id}>
              <Link href={gapHref(g)}
                className="flex items-center gap-3 rounded-[16px] px-2.5 py-2 transition-transform active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ ...wellSurface, outlineColor: C.primary }}>
                <ClientAvatar name={g.client_name} photoUrl={g.client_photo} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-[820]"
                  style={{ background: `linear-gradient(135deg, ${vivid.rose}, ${vivid.roseDeep})`, color: vivid.ink }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-[750]" style={{ color: C.ink }}>{g.client_name}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {gapChips(g).map((chip) => {
                      const c = chip.severity === 'danger' ? C.danger : C.warningText;
                      return (
                        <span key={chip.label} className="rounded-full px-2 py-[1px] text-[12px] font-[750]"
                          // Dark text on a tint, not the hue as text: amber on
                          // white is under 3:1, so the colour stays a mark.
                          style={{ background: `color-mix(in srgb, ${c} 12.16%, transparent)`, color: C.ink, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 30.2%, transparent)` }}>
                          {chip.label}
                        </span>
                      );
                    })}
                  </span>
                </span>
                <ChevronRight size={15} aria-hidden style={{ color: C.muted }} />
              </Link>
            </li>
          ))}
        </ul>

        {total > GAPS_SHOWN && (
          <Link href="/pt-os/clients"
            className="mt-2 inline-flex items-center gap-1 px-2.5 text-[12px] font-[750]" style={{ color: C.primary }}>
            {total - GAPS_SHOWN} more in Clients <ChevronRight size={13} aria-hidden />
          </Link>
        )}
      </Glass>
    </section>
  );
}

// ─── Section 2.5 — Mobile Quick Actions (visible on mobile only) ──────────────
export function MobileQuickActions() {
  const actions = QUICK_ACTIONS;
  return (
    <div className="lg:hidden -mx-3 px-3">
      <SectionLabel icon={<Sparkles size={10} />}>Quick Actions</SectionLabel>
      <div className="relative">
      <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-hide">
        {actions.map((a, i) => (
          <m.div key={a.label} className="shrink-0"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.04, duration: 0.3 }}>
          <Link href={a.href}
            className="flex flex-col items-center gap-1.5 rounded-[18px] p-3 transition active:scale-95"
            style={{ ...chipSurface, minWidth: 76 }}>
            <span className="flex h-10 w-10 items-center justify-center rounded-[13px] text-white"
              style={enamelFill((['rose', 'amber', 'green', 'blue', 'violet'] as EnamelTone[])[i % 5])}>
              <a.icon size={17} />
            </span>
            <span className="text-[12px] font-[700] leading-tight text-center whitespace-nowrap" style={{ color: C.ink }}>
              {a.label}
            </span>
          </Link>
          </m.div>
        ))}
      </div>
        {/* There are eleven tiles in a horizontal strip; without an edge cue
            the last visible one looks like the end of the list. */}
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-7"
          style={{ background: 'linear-gradient(to left, var(--bg-canvas), transparent)' }} />
      </div>
    </div>
  );
}
