'use client';

// The dashboard's hero banner and the first-run setup card. Kept out of
// PtOsDashboard.tsx so the home screen composes cockpit cards instead of
// owning every detail.

import { m } from 'framer-motion';
import Link from 'next/link';
import {
  CheckCircle2, ChevronRight, ClipboardCheck, Crown, Dumbbell, Sparkles, UserPlus,
} from 'lucide-react';
import { palette, rgba } from '@/lib/palette';
import { fmtDate } from '@/lib/format';
import FounderBadge from '@/components/FounderBadge';
import {
  pastel as vivid, chipSurface, enamelFill, greenAction, roseAction, softIcon, wellSurface,
} from '@/components/dashboards/pastelTheme';
import type { SetupProgress } from '@/components/dashboards/PtOsDashboard';
import { C, Glass } from './dashboardShared';

function greeting() {
  const h = new Date().getHours();
  if (h < 5)  return 'Night owl';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Working late';
}

/**
 * First run, not a dashboard of zeros.
 *
 * `active_pt_clients` only counts clients whose PT term has started, and
 * `expired_clients` only counts finished terms. A studio with neither has no
 * money, renewal or session history to show yet, so the zero-value cards are
 * withheld and this checklist takes their place.
 *
 * The three steps are derived, not decorative. The dashboard returns how many
 * clients have finished each one (`setup`), so the card can say "intake done"
 * instead of repeating the same three instructions forever. When all three
 * are done it stops being a checklist and points at the one thing left:
 * enrolling the client in PT, which is what makes the numbers appear.
 *
 * `setup` is absent on an older backend and on a studio that already has an
 * active or expired term; both fall back to all-zero, i.e. the first step.
 */
export function NewStudioCard({ setup }: { setup?: SetupProgress | null }) {
  const added = (setup?.clients_added ?? 0) > 0;
  const intake = (setup?.intake_complete ?? 0) > 0;
  const plan = (setup?.plan_assigned ?? 0) > 0;
  const done = [added, intake, plan];
  const doneCount = done.filter(Boolean).length;
  const complete = doneCount === 3;

  const steps = [
    {
      icon: UserPlus, title: 'Add the client', body: 'Name, contact and the basics.',
      href: '/pt-os/new-client', done: added,
    },
    {
      icon: ClipboardCheck, title: 'Complete the intake', body: 'Consent, PAR-Q and goals.',
      href: '/pt-os/clients?status=pending', done: intake,
    },
    {
      icon: Dumbbell, title: 'Build and assign a plan', body: 'Start from a template or the builder.',
      href: '/pt-os/workout-plans', done: plan,
    },
  ];

  return (
    <Glass className="overflow-hidden p-5 sm:p-6" wash={C.primary}>
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white"
          style={enamelFill(complete ? 'green' : 'rose')}>
          {complete ? <CheckCircle2 size={18} /> : <Sparkles size={18} />}
        </span>
        <div className="min-w-0">
          <h3 className="text-[17px] font-[850] tracking-[-0.025em]" style={{ color: C.ink }}>
            {complete ? 'Setup complete' : 'No active clients yet'}
          </h3>
          <p className="mt-1 text-[12.5px] leading-[1.55]" style={{ color: C.muted }}>
            {complete
              ? 'Intake and the plan are done. Enrol the client in PT to activate their term — the dashboard fills in from there.'
              : 'Add your first client and the dashboard fills in as you go. Already added someone? Open Clients to finish their enrolment.'}
          </p>
          {!complete && (
            <p className="mt-1.5 text-[12px] font-[700] tabular-nums" style={{ color: C.primary }}>
              {doneCount} of 3 done
            </p>
          )}
        </div>
      </div>

      {!complete && (
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title}>
              <Link href={s.href}
                className="flex h-full items-start gap-2.5 rounded-[16px] px-3 py-2.5 transition-transform active:scale-[0.985]"
                style={{
                  ...wellSurface,
                  backgroundImage: s.done
                    ? `linear-gradient(160deg, white 0%, color-mix(in srgb, ${palette.emerald[500]} 9.41%, transparent) 100%)`
                    : wellSurface.backgroundImage,
                }}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]"
                  style={s.done
                    ? softIcon(palette.emerald[500], palette.emerald[700])
                    : softIcon(C.primary, C.primary)}>
                  {s.done ? <CheckCircle2 size={14} /> : <s.icon size={14} />}
                </span>
                <div className="min-w-0">
                  <p className="text-[12px] font-[750]" style={{ color: C.ink }}>
                    {s.done ? s.title : `${i + 1}. ${s.title}`}
                    {s.done && <span className="sr-only"> — done</span>}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-[1.45]" style={{ color: C.muted }}>{s.body}</p>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {complete ? (
          <Link href="/pt-os/clients?status=pending"
            className="inline-flex h-[44px] items-center gap-1.5 rounded-full px-5 text-[13px] font-[750] text-white transition-transform active:scale-[0.98]"
            style={greenAction}>
            <CheckCircle2 size={15} /> Enrol in PT
          </Link>
        ) : (
          <Link href={added ? '/pt-os/clients?status=pending' : '/pt-os/new-client'}
            className="inline-flex h-[44px] items-center gap-1.5 rounded-full px-5 text-[13px] font-[750] text-white transition-transform active:scale-[0.98]"
            style={roseAction}>
            {added ? <><ClipboardCheck size={15} /> Finish enrolment</> : <><UserPlus size={15} /> Add your first client</>}
          </Link>
        )}
        {!added && (
          <Link href="/pt-os/clients"
            className="inline-flex h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-[700]"
            style={{ ...chipSurface, color: C.ink }}>
            Open Clients <ChevronRight size={14} />
          </Link>
        )}
      </div>
    </Glass>
  );
}

// ─── Section 1 — Hero Welcome Header ───────────────────────────────────────────
export function HeroHeader({ coach, studioName, founderNumber }: {
  coach: string; studioName: string; founderNumber: number | null;
}) {
  const now = new Date();
  // One date format on the screen: the weekday for orientation, then the
  // app's DD-MM-YYYY. The long "Sunday, 22 November 2026" was the only date
  // on the dashboard written a different way from every card below it.
  const dateStr = `${now.toLocaleDateString('en-IN', { weekday: 'long' })} · ${fmtDate(now)}`;

  return (
    <m.div
      initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className="relative isolate overflow-hidden rounded-[20px] sm:rounded-[24px]"
      style={{
        // Airy pastel wash rather than the dark arrival slab: this screen's
        // hero is a light health-app card that lets the day sit directly under
        // it without a second dark layer competing for attention.
        background:
          `radial-gradient(120% 140% at 100% 0%, ${rgba(vivid.sage, 0.95)} 0%, ${rgba(vivid.sage, 0)} 55%),`
          + ` radial-gradient(100% 120% at 0% 100%, ${rgba(vivid.mist, 0.48)} 0%, ${rgba(vivid.mist, 0)} 60%),`
          + ` linear-gradient(160deg, ${vivid.white} 0%, ${rgba(vivid.sage, 0.38)} 100%)`,
        border: '1px solid rgb(var(--rgb-white) / 0.95)',
        boxShadow: '0 1px 2px rgb(var(--rgb-pastel-ink) / 0.04), 0 20px 44px -32px rgb(var(--rgb-pastel-ink) / 0.25)',
      }}
    >
      {/* Shared depth layers, re-lit for a light surface. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="hero-spec" style={{ background: 'linear-gradient(115deg, rgb(var(--rgb-white) / 0.55) 0%, rgb(var(--rgb-white) / 0) 38%)', opacity: 1 }} />
        <span className="hero-vignette" style={{ background: `radial-gradient(105% 100% at 50% 34%, rgb(var(--rgb-white) / 0) 40%, ${rgba(vivid.mist, 0.30)} 100%)` }} />
        <span className="hero-grain" style={{ opacity: 0.06, mixBlendMode: 'soft-light' }} />
      </div>
      <span aria-hidden className="hero-hair-t" style={{ background: 'linear-gradient(90deg, transparent, rgb(var(--rgb-white) / 0.95), transparent)' }} />
      <span aria-hidden className="hero-hair-b" style={{ background: `linear-gradient(90deg, transparent, ${rgba(vivid.mist, 0.55)}, transparent)` }} />
      <span aria-hidden className="hero-bevel" style={{ background: 'linear-gradient(180deg, rgb(var(--rgb-white) / 0.95), rgb(var(--rgb-pastel-ink) / 0.04) 24%, rgb(var(--rgb-pastel-ink) / 0.06) 100%)' }} />

      {/* ── Two passes of trimming, measured off the CSS, not eyeballed ─────
          It started at ~224px on a phone and ~248px from sm up. The first pass
          took 10% out of the padding and the vertical gaps in proportion,
          leaving ~202/~226.

          A further 20% is ~41px and ~45px, and that is more than the remaining
          gaps hold — they total about 30. So the second pass could not come
          from air alone, and the choice was to squash the crest and the
          wordmark or to drop something.

          The flourish divider went: 19px of pure decoration, and the only
          thing in the stack carrying no information. Everything that says
          something — the crest, the greeting, the wordmark, the founder badge,
          the date — is still here, and the wordmark's type size is untouched.

          The rest: py 12→8 / 14→8, crest 36→32, and one step off each
          remaining gap. 41px and 45px, or 20.3% and 19.9%. */}
      <div className="relative z-10 flex flex-col items-center justify-center py-3 px-6 text-center">
        {/* Crest */}
        <div className="hero-coin mb-2 flex h-10 w-10 items-center justify-center rounded-full"
          style={{
            background: `radial-gradient(circle at 35% 30%, ${vivid.white} 0%, ${vivid.sage} 62%, ${vivid.mist} 100%)`,
            boxShadow: 'inset 0 1px 0 rgb(var(--rgb-white) / 0.95), 0 8px 18px -10px rgb(var(--rgb-pastel-ink) / 0.30)',
          }}>
          <Crown size={17} style={{ color: vivid.ink }} />
        </div>

        {/* Greeting eyebrow */}
        <p className="mb-1 text-[12px] sm:text-[12px] font-[750] uppercase tracking-[0.24em]"
          style={{ color: vivid.muted }}>
          {greeting()} · {coach}
        </p>

        <h1
          className="text-[32px] sm:text-[44px] font-[850] tracking-[-0.035em] leading-[1.02]"
          style={{ color: vivid.ink }}
        >
          {studioName}
        </h1>

        {/* Under the wordmark rather than beside it: the hero name is a
            fluid-size headline, and an inline badge would ride its baseline
            differently at every breakpoint. */}
        {founderNumber != null && (
          <div className="mt-2 flex justify-center">
            <FounderBadge number={founderNumber} size="lg" />
          </div>
        )}

        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] sm:text-[12px] font-[700] uppercase tracking-[0.14em]"
          style={{ background: 'rgb(var(--rgb-white) / 0.72)', color: vivid.ink, border: '1px solid rgb(var(--rgb-pastel-ink) / 0.07)' }}>
          <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: vivid.greenDeep }} />
          {dateStr}
        </p>
      </div>

    </m.div>
  );
}
