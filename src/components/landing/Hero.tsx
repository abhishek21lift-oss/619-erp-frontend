import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Container } from './primitives';
import StudioMark from './StudioMark';
import { C, PRIMARY_BUTTON, STAGE } from './tokens';

/**
 * The first screen.
 *
 * Centred, like a product page: one sentence, one sub-line, one action, and
 * the studio mark standing underneath it. The mark is the real artwork, not a
 * mocked dashboard of invented clients and rupee figures — the page should not
 * show anything the product would not show them.
 */

/** `trialDays` is null until the live plan config has loaded — never a guess. */
export default function Hero({ trialDays }: { trialDays: number | null }) {
  // CSS animation, transform only: the server-rendered hero stays visible and
  // readable before hydration, so first paint never waits on JavaScript.
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0" style={{ background: STAGE.light }} />
      </div>

      <Container className="relative pb-10 pt-[calc(max(env(safe-area-inset-top),0px)+7rem)] sm:pb-16 sm:pt-[calc(max(env(safe-area-inset-top),0px)+8.5rem)]">
        <div className="mx-auto max-w-[860px] text-center">
          <p className="landing-rise text-[17px] font-[600] tracking-[-0.01em]" style={{ color: C.blueHi }}>
            Gym, fitness studio &amp; personal trainer software for India
          </p>

          <h1
            id="hero-title"
            className="landing-rise mt-3 text-[clamp(2.6rem,6.2vw,4.6rem)] font-[600] leading-[1.03] tracking-[-0.035em]"
            style={{ color: C.ink, animationDelay: '0.06s' }}
          >
            Gym &amp; fitness studio software,
            <br className="hidden sm:block" /> built as one.
          </h1>

          <p
            className="landing-rise mx-auto mt-6 max-w-[620px] text-[17px] leading-[1.5] sm:text-[20px]"
            style={{ color: C.muted, animationDelay: '0.14s' }}
          >
            The client management app for personal trainers and PT-led gyms in India: clients,
            programmes, nutrition, UPI &amp; cash payments, GST invoices and WhatsApp reminders in
            one place. AI drafts workouts and diet plans; you review and edit before a client sees
            them.
          </p>

          <div className="landing-rise mt-8 flex flex-col items-center gap-4 sm:flex-row sm:justify-center" style={{ animationDelay: '0.22s' }}>
            <Link href="/start-free" className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              Start free
            </Link>
            <a
              href="#product"
              className="group inline-flex min-h-[44px] items-center gap-0.5 text-[17px] font-[500] transition-opacity hover:opacity-70"
              style={{ color: C.blueHi }}
            >
              See what’s inside
              <ChevronRight size={17} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
            </a>
          </div>

          <p className="landing-rise mt-4 text-[13px]" style={{ color: C.faint, animationDelay: '0.3s' }}>
            {trialDays ? `${trialDays}-day free trial` : 'Free trial'} · No card required
          </p>
        </div>

        <div className="landing-rise mx-auto mt-10 max-w-[420px] sm:mt-14" style={{ animationDelay: '0.34s' }}>
          <StudioMark size={340} priority />
        </div>

        {/* The studio's training week: the one owned motif on the public
            surface, kept quiet and decorative so it never reads as data. */}
        <div aria-hidden className="landing-rise mx-auto mt-7 flex w-fit items-center gap-1.5" style={{ animationDelay: '0.42s' }}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => {
            const training = i === 0 || i === 2 || i === 4;
            return (
              <span
                key={i}
                className="grid h-8 w-8 place-items-center rounded-full text-[12px] font-[600]"
                style={training
                  ? { background: i === 2 ? C.blue : C.blueWash, color: i === 2 ? C.canvas : C.blueHi }
                  : { background: C.canvasAlt, color: C.faint }}
              >
                {day}
              </span>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
