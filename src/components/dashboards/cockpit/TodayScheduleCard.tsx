'use client';

// Today's Sessions — the first card under the hero. Kept out of
// PtOsDashboard.tsx so the home screen composes cockpit cards instead of
// owning every detail.

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { m, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle, CalendarClock, CalendarPlus, CheckCircle2, ChevronRight, ClipboardCheck,
} from 'lucide-react';
import ClientAvatar from '@/components/pt-os/ClientAvatar';
import { cn } from '@/components/ui/cn';
import { fmtTime12 } from '@/lib/format';
import type { TodayClient, TodayRoster, WorkoutPendingReview } from '@/lib/api';
import { programmeNote } from '@/lib/today-notes';
import type { AsyncState } from '@/lib/use-async';
import {
  calm, ghostAction, primaryAction, softAction,
} from '@/components/dashboards/pastelTheme';
import { EASE, Glass, Skel } from './dashboardShared';

// ─── Today's Schedule — the first thing under the hero ────────────────────────
//
// The question a studio owner opens the app to answer: who am I training today,
// and what are they doing. It sits directly under the hero because it is the
// only section whose answer changes what happens in the next hour — revenue and
// retention can wait until after the 7am.
//
// ── Why this is deliberately quiet ─────────────────────────────────────────
//
// It used to be the loudest thing on the page. A tinted header band, a 40px
// saturated red icon with a coloured glow, the session count set at 27px, a
// progress ring, and then "next up" rendered as a full navy gradient slab with
// its own light source — directly beneath a navy gradient hero. Two heavy dark
// cards stacked, and the eye went to the second one. The hero stopped being the
// hero.
//
// So the hierarchy is carried by position and one small label instead of by a
// second slab: flat header, no ring, no oversized count, and the next session
// marked with a chip rather than a card of its own. Nothing here out-weighs the
// thing above it.
//
// ── Two lists, one queue ───────────────────────────────────────────────────
//
// A BOOKED slot is a row in pt_sessions with a time. A DUE client is one whose
// programme prescribes today's weekday, whether or not anyone wrote it in the
// diary. They used to be rendered as two separate sections, which asked the
// reader to merge them mentally to answer "who is next".
//
// They are one queue now, in the order the day happens: booked slots by their
// start time, then the untimed ones. Nobody has said when the untimed sessions
// are, so they cannot be interleaved honestly — they go after, in roster order.
//
// Both lists are kept, because a studio that works off programmes rather than
// an appointment book has an empty pt_sessions table, and a panel that can only
// ever say "nothing scheduled" trains the reader to skip it.
//
// ── What is not shown ──────────────────────────────────────────────────────
//
// Completed sessions. This card answers "what is left", and a finished session
// is not left. Cancelled ones go too — same reasoning, and with only two rows
// visible, one of them spent on a session that is not happening is a row
// wasted. The count of finished sessions is still on the card, in small text,
// so the day's progress is not lost with them.
//
// ── Two rows ───────────────────────────────────────────────────────────────
//
// The whole day used to be listed. On a phone that pushed everything below it
// off the screen for a panel whose job is "what next". Two rows is what you can
// act on before looking again; the rest is one tap away and the tap is labelled
// with how many.
//
// ── Why the programme name and not the session title ──────────────────────
//
// pt_sessions.title is usually "PT Session", which tells a trainer nothing.
// What they want at 6:55 is the programme they are about to coach.

/** How many rows the card shows before deferring to the full list. */
export const TODAY_VISIBLE = 2;

/** A booked slot and a due client, reduced to the fields a row needs. */
export type TodayRow = {
  key: string;
  name: string | null;
  photo: string | null;
  sub: string;
  /** Wall-clock start, or null for a due client nobody has scheduled. */
  time: string | null;
  href: string;
  /**
   * This session has been started and not finished.
   *
   * The card cannot work this out for itself: the queue is already ordered
   * with the running session first, so a card that assumed "row one is
   * running" would label the first row LIVE on a morning where nobody has
   * started yet. Which is most mornings.
   */
  live: boolean;
  /**
   * Why this client is on today's list. A booked slot is an appointment; a
   * programme/enrolment row is only the day they usually train. The card used
   * to call both "Next" and offer "Start", which read as a booking the studio
   * did not have.
   */
  source: TodayClient['source'];
  /**
   * Something about the programme the trainer should know before starting:
   * it ran past its last week, or it has nothing in it. Null when all's well.
   */
  note: string | null;
};

/**
 * Everything still to do today, in the order the day happens.
 *
 * Exported and pure because the rules in it are the ones that are easy to get
 * quietly wrong and impossible to see in a screenshot: a completed session
 * that stays in the list, an out-of-order queue, a cap that counts the wrong
 * rows. Testing them through the rendered dashboard would mean mocking half
 * the app to assert on data.
 *
 * ── Now, then next ────────────────────────────────────────────────────────
 *
 * Two rows are visible, and they answer two different questions: who is on
 * the floor right now, and who walks in after them. So a session that has
 * been STARTED comes first, whatever the clock says — a 07:00 client still
 * training at 07:40 is the one the trainer is standing in front of, and the
 * 07:30 client who has not arrived is not.
 *
 * That is the only reordering this does, and it is a STABLE partition: within
 * the running rows and within the rest, the server's order is untouched. The
 * roster arrives ordered — earliest first, untimed after, rest days last —
 * and a second opinion about the clock here would put this card and the full
 * list at /pt-os/today into disagreement about who is next.
 *
 * Finishing a workout sets the session to completed, which drops it out
 * entirely; whoever was second becomes first, and the queue closes up behind
 * them without anything else having to happen.
 */
export function buildTodayQueue(roster: TodayClient[]): TodayRow[] {
  const running = (c: TodayClient) => c.session_status === 'in_progress';
  const remaining = roster
    // A finished session is not "left to do". With two rows visible, one spent
    // on somebody already trained is a row wasted.
    .filter((c) => c.session_status !== 'completed')
    // A rest day is a real answer on the full list, where there is room to say
    // "nothing scheduled". It is not one of the two things left to do.
    .filter((c) => !c.is_rest_day);

  return [...remaining.filter(running), ...remaining.filter((c) => !running(c))]
    .map((c) => ({
      key: c.client_id,
      name: c.client_name,
      photo: c.client_photo,
      live: running(c),
      sub: !c.plan_name
        ? 'No programme yet'
        : c.planned_exercises > 0
          ? `${c.plan_name} · ${c.planned_exercises} exercise${c.planned_exercises === 1 ? '' : 's'}`
          : c.plan_name,
      time: c.start_time,
      // Every row goes to the same place: the full list, in this same order,
      // where each client has their own Start button.
      href: '/pt-os/today',
      source: c.source,
      note: programmeNote(c),
    }));
}

// programmeNote lives in lib/today-notes so /pt-os/today can use it without
// importing the dashboard; re-exported here for callers that already do.
export { programmeNote } from '@/lib/today-notes';

function avatarTint(name: string | null, index: number) {
  const seed = [...(name ?? '')].reduce((n, ch) => n + ch.charCodeAt(0), index);
  return seed % 2 === 0
    ? { bg: calm.avatarRoseBg, fg: calm.avatarRoseInk }
    : { bg: calm.avatarSandBg, fg: calm.avatarSandInk };
}

export function TodaySchedule({ pendingReviews, reviewsSettled, reviewsFailed, roster }: {
  pendingReviews: WorkoutPendingReview[];
  /** False until the review read has answered — the card must not call the
   *  day done while it is still checking. */
  reviewsSettled: boolean;
  /** True when the review read failed and there is no earlier answer to use. */
  reviewsFailed: boolean;
  /** The dashboard parent's one roster read; this card no longer fetches. */
  roster: AsyncState<TodayRoster>;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();

  const clients = useMemo(() => roster.data?.clients ?? [], [roster.data?.clients]);
  const done = clients.filter((c) => c.session_status === 'completed').length;
  const queue = useMemo(() => buildTodayQueue(clients), [clients]);
  const loading = roster.loading;
  const failed = !!roster.error && !roster.data;

  const shown = queue.slice(0, TODAY_VISIBLE);
  const hidden = queue.length - shown.length;
  // The day's ring: sessions finished out of sessions the day holds. A rest
  // day is not a session, so it is out of both.
  const dayTotal = done + queue.length;
  const reviewCount = pendingReviews.length;
  const latestReview = pendingReviews[0] ?? null;

  return (
    <Glass className="overflow-hidden">
      <div className="flex items-center gap-2.5 px-[15px] pt-[13px] pb-2 sm:gap-3 sm:px-[18px] sm:pt-[14px] sm:pb-[10px]">
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] sm:h-[34px] sm:w-[34px] sm:rounded-[11px]"
          style={{ background: calm.roseSoft, color: calm.rose }}>
          <CalendarClock size={16} className="sm:h-[17px] sm:w-[17px]" />
        </span>
        <h3 className="min-w-0 flex-1 truncate text-[15px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>
          Today&apos;s sessions
        </h3>
        {roster.hasResolved && dayTotal > 0 && (
          <span className="shrink-0 rounded-full px-[11px] py-1 text-[12px] font-[650] tabular-nums"
            style={{ background: calm.countBg, border: `1px solid ${calm.countLine}`, color: calm.ink2 }}>
            {done} / {dayTotal} done
          </span>
        )}
      </div>

      <div className="pb-[5px] sm:pb-[6px]">
        {loading && !roster.hasResolved && (
          <div className="space-y-2 px-[14px] pb-3 pt-1 sm:px-[18px]">
            {[1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skel w="w-11" h="h-11" r="rounded-full" />
                <div className="flex-1 space-y-1.5"><Skel w="w-28" h="h-3" /><Skel w="w-36" h="h-2.5" /></div>
              </div>
            ))}
          </div>
        )}

        {!loading && queue.length === 0 && !reviewsSettled && (
          <div className="flex items-center gap-3 px-[14px] pb-3 pt-1 sm:px-[18px]">
            <Skel w="w-9" h="h-9" r="rounded-full" />
            <div className="flex-1 space-y-1.5"><Skel w="w-36" h="h-3" /><Skel w="w-24" h="h-2.5" /></div>
          </div>
        )}

        {!loading && queue.length === 0 && reviewsSettled && reviewCount === 0 && (
          failed ? (
            /* The hero dock reads the same failed fetch. Saying "Nothing on
               today" here would contradict it and state, as fact, something
               this read did not check. */
            <div className="flex flex-col items-center px-[14px] py-4 text-center sm:px-[18px]">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px]"
                style={{ background: calm.amberSoft, color: calm.amber, border: `1px solid ${calm.amberLine}` }}>
                <AlertTriangle size={18} />
              </span>
              <p className="mt-2 text-[14px] font-[650] tracking-[-0.015em]" style={{ color: calm.ink }}>
                Today&apos;s list didn&apos;t load.
              </p>
              <p className="mt-0.5 max-w-[34ch] text-[12px] leading-[1.5]" style={{ color: calm.muted }}>
                Check the connection, then open Today for the full list.
              </p>
              <Link href="/pt-os/today"
                className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-[650] transition-transform active:scale-95"
                style={primaryAction}>
                Open today <ChevronRight size={13} />
              </Link>
            </div>
          ) : done > 0 ? (
            /* A finished day is one line, not a 150px empty state. The tall
               centred block was the same shape as "nothing on today", which
               made a completed day look like a screen waiting for input. */
            <div className="flex items-center gap-3 px-[14px] py-3.5 sm:px-[18px]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                style={{ background: calm.mintSoft, color: calm.mint }}>
                <CheckCircle2 size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>
                  {reviewsFailed ? 'Sessions done for today' : 'All done for today'}
                </p>
                {reviewsFailed && (
                  <p className="mt-0.5 text-[12px] leading-[1.45]" style={{ color: calm.muted }}>
                    The review queue did not come back — check it before closing the day.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center px-[14px] py-4 text-center sm:px-[18px]">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px]"
                style={{ background: calm.roseSoft, color: calm.rose }}>
                <CalendarClock size={18} />
              </span>
              <p className="mt-2 text-[14px] font-[650] tracking-[-0.015em]" style={{ color: calm.ink }}>
                Nothing on today
              </p>
              <p className="mt-0.5 max-w-[34ch] text-[12px] leading-[1.5]" style={{ color: calm.muted }}>
                {/* Names all three sources: a studio whose training days live on
                    the enrolment form must not be told nobody trains today. */}
                No bookings, programme day or enrolment today.
              </p>
              {reviewsFailed && (
                <p className="mt-1 max-w-[34ch] text-[12px] leading-[1.5]" style={{ color: calm.muted }}>
                  The review queue did not come back — check it before closing the day.
                </p>
              )}
              <button onClick={() => router.push('/pt-os/schedule-session')}
                className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-[650] transition-transform active:scale-95"
                style={primaryAction}>
                <CalendarPlus size={13} /> Schedule a session
              </button>
            </div>
          )
        )}

        {shown.length > 0 && (
          <div>
            {shown.map((r, i) => {
              // Two different promises, and the row has to say which it is.
              //
              // ON THE FLOOR is the session that has been started and not
              // finished — the person the trainer is standing in front of.
              // NEXT is the first one that has not, whether that is row one on
              // a morning nobody has begun, or row two behind a live session.
              //
              // The queue is already ordered so this is a matter of reading
              // `live` rather than counting rows: labelling by index alone
              // would put NEXT on a client who is mid-set.
              const booked = r.source === 'booked';
              // Only a real appointment is "next". A programme or enrolment
              // day is the day they usually train, not a slot the studio is
              // holding, and the card must not promote it with the same word.
              const nextUp = !r.live && booked
                && !shown.slice(0, i).some((p) => !p.live && p.source === 'booked');
              const t12 = r.time ? fmtTime12(r.time) : null;
              const stateLabel = r.live ? 'On the floor' : nextUp ? 'Next'
                : !booked ? (r.source === 'programme' ? 'Programme day' : 'Training day') : null;
              const tint = avatarTint(r.name, i);
              return (
                <m.button
                  key={r.key}
                  type="button"
                  onClick={() => router.push(r.href)}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reduce ? 0 : i * 0.06, duration: 0.3, ease: EASE }}
                  className="group flex w-full flex-col border-t px-[14px] py-[11px] text-left transition-transform active:scale-[0.985] sm:px-[18px]"
                  style={{ borderTopColor: calm.line2 }}
                >
                  <span className="flex w-full items-center gap-[9px] sm:gap-[11px]">
                  {/* Time first, the way a day is read. A due client with no
                      time says "Any time" rather than inventing one. */}
                  <span className="flex w-[44px] shrink-0 flex-col items-center leading-none sm:w-[50px]">
                    {t12 ? (
                      <>
                        <span className="text-[13.5px] font-[700] tabular-nums tracking-[-0.02em] sm:text-[14px]" style={{ color: calm.ink }}>
                          {t12.replace(/\s?[AP]M$/i, '')}
                        </span>
                        <span className="mt-1 text-[12px] font-[600] uppercase tracking-[0.04em]" style={{ color: calm.muted }}>
                          {/[AP]M$/i.exec(t12)?.[0] ?? ''}
                        </span>
                      </>
                    ) : (
                      <span className="text-center text-[12px] font-[600] leading-[1.2]" style={{ color: calm.muted }}>Any<br />time</span>
                    )}
                  </span>

                  {/* The avatar: a quiet tinted disc, with a live dot when the
                      session is open. */}
                  <span className="relative shrink-0">
                    <ClientAvatar
                      name={r.name}
                      photoUrl={r.photo}
                      className="flex h-[34px] w-[34px] items-center justify-center rounded-full text-[12px] font-[700] sm:h-9 sm:w-9"
                      style={{ background: tint.bg, color: tint.fg }} />
                    {r.live && (
                      <span aria-hidden className={cn('absolute -bottom-0.5 -right-0.5 h-[10px] w-[10px] rounded-full ring-2 ring-white', !reduce && 'animate-pulse')}
                        style={{ background: calm.mint }} />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    {/* The state sits ABOVE the name, not beside it: beside it,
                        a phone row had room for "M" of "Myself". */}
                    {stateLabel && (
                      <span className="mb-0.5 inline-flex h-5 items-center rounded-[6px] px-[7px] text-[12px] font-[650] tracking-[0.01em]"
                        style={r.live
                          ? { background: calm.mintSoft, color: calm.mintInk }
                          : { background: calm.neutralChip, color: calm.ink2 }}>
                        {stateLabel}
                      </span>
                    )}
                    <span className="block truncate text-[14px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>
                      {r.name ?? 'Unknown client'}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] font-[500]" style={{ color: calm.ink2 }}>
                      {/* Kept as one string with the time for the full list's
                          parity: fmtTime12(r.time) is what both screens show. */}
                      <span className="sr-only">{r.time ? `${fmtTime12(r.time)} · ` : ''}</span>
                      {r.sub}
                    </span>
                  </span>

                  {/* Resume, not Start, once a log is open — pressing Start on
                      a session already running is how a trainer ends up with
                      two logs for one workout. */}
                  <span className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-[10px] px-[13px] text-[12.5px] font-[650] transition-transform group-hover:translate-x-0.5 sm:h-[34px] sm:px-[11px] sm:text-[12px]"
                    style={r.live ? ghostAction : booked ? primaryAction : softAction}>
                    {r.live ? 'Resume' : booked ? 'Start' : 'Open'} <ChevronRight size={12} />
                  </span>
                  </span>

                  {/* A programme warning gets the row's full width — squeezed
                      into the text column it read "Finished 1 we…". */}
                  {r.note && (
                    <span className="mt-2 flex w-full items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-[12px] font-[600]"
                      style={{ background: calm.amberSoft, borderColor: calm.amberLine, color: calm.amber }}>
                      <AlertTriangle size={12} className="shrink-0" />
                      <span className="min-w-0">{r.note}</span>
                    </span>
                  )}
                </m.button>
              );
            })}

            {hidden > 0 && (
              <button
                type="button"
                onClick={() => router.push('/pt-os/today')}
                className="mx-auto mt-1 flex items-center justify-center gap-1 rounded-full px-4 py-2 text-[12px] font-[650] transition active:scale-[0.98]"
                style={{ ...softAction, color: calm.roseDeep }}
              >
                +{hidden} more today <ChevronRight size={13} />
              </button>
            )}
          </div>
        )}

        {reviewsFailed && shown.length > 0 && (
          <p className="mt-2 px-[14px] text-[12px] leading-[1.5] sm:px-[18px]" style={{ color: calm.muted }}>
            The review queue did not come back — check it before closing the day.
          </p>
        )}

        {/* A submitted member workout is `completed` for the roster, so the
            card above is right that the session happened — and wrong to imply
            nothing is left. The review is the remaining work, and it is shown
            here rather than only on the client's workout-log page, which the
            dashboard had no reason to send anyone to. */}
        {reviewCount > 0 && latestReview && (
          <button
            type="button"
            onClick={() => router.push(`/pt-os/clients/${latestReview.client_id}/workout-log`)}
            className="flex w-full items-center gap-2.5 border-t px-[14px] py-3 text-left transition-transform active:scale-[0.985] sm:px-[18px]"
            style={{ borderTopColor: calm.line2 }}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
              style={{ background: calm.amberSoft, color: calm.amber }}>
              <ClipboardCheck size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-[650] tracking-[-0.01em]" style={{ color: calm.ink }}>
                {reviewCount} self-{reviewCount === 1 ? 'workout' : 'workouts'} to review
              </span>
              <span className="mt-0.5 block truncate text-[12px] font-[500]" style={{ color: calm.muted }}>
                {done > 0 ? 'Today’s sessions are done. ' : ''}
                Latest: {latestReview.client_name}
              </span>
            </span>
            <span className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-[10px] px-3 text-[12px] font-[650]"
              style={{ background: calm.amberSoft, border: `1px solid ${calm.amberLine}`, color: calm.amber }}>
              Review <ChevronRight size={12} />
            </span>
          </button>
        )}
      </div>
    </Glass>
  );
}
