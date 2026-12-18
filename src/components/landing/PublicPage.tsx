import type { ReactNode } from 'react';
import LandingNav from './LandingNav';
import Footer from './Footer';
import { C, SHADOW, STAGE } from './tokens';

/**
 * Shared shell for the public marketing and trust pages added in the SEO P0
 * pass. Same bar, tokens and footer as `/` and `/pt-os`; content stays
 * server-rendered so a crawler reads it without running JavaScript.
 */
export const PUBLIC_SITE_NAV = [
  { label: 'PT OS', href: '/pt-os' },
  { label: 'Gym software India', href: '/gym-software-india' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Compare', href: '/compare' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
] as const;

export default function PublicPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen" style={{ background: C.canvas, color: C.body }}>
      <LandingNav items={PUBLIC_SITE_NAV} />
      <main id="main-content">{children}</main>
      <Footer />
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  sub,
  actions,
  note,
}: {
  eyebrow: string;
  title: ReactNode;
  sub: ReactNode;
  actions?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <section aria-labelledby="page-title" className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0" style={{ background: STAGE.light }} />
      </div>
      <div className="relative mx-auto w-full max-w-[1024px] px-6 pb-14 pt-[calc(max(env(safe-area-inset-top),0px)+7rem)] sm:pb-20 sm:pt-[calc(max(env(safe-area-inset-top),0px)+8.5rem)]">
        <div className="mx-auto max-w-[860px] text-center">
          <p className="text-[17px] font-[600] tracking-[-0.01em]" style={{ color: C.blueHi }}>
            {eyebrow}
          </p>
          <h1
            id="page-title"
            className="mt-3 text-[clamp(2.4rem,5.6vw,4.1rem)] font-[600] leading-[1.05] tracking-[-0.032em]"
            style={{ color: C.ink }}
          >
            {title}
          </h1>
          <p
            className="mx-auto mt-6 max-w-[680px] text-[17px] leading-[1.55] sm:text-[20px]"
            style={{ color: C.muted }}
          >
            {sub}
          </p>
          {actions && (
            <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
              {actions}
            </div>
          )}
          {note && (
            <p className="mt-4 text-[13px]" style={{ color: C.faint }}>
              {note}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function PageSection({
  id,
  eyebrow,
  title,
  sub,
  alt = false,
  align = 'center',
  children,
}: {
  id: string;
  eyebrow?: ReactNode;
  title?: ReactNode;
  sub?: ReactNode;
  alt?: boolean;
  align?: 'center' | 'left';
  children?: ReactNode;
}) {
  const center = align === 'center';
  return (
    <section
      id={id}
      aria-labelledby={title ? `${id}-title` : undefined}
      className="relative scroll-mt-24 py-20 sm:py-24"
      style={alt ? { background: C.canvasAlt } : undefined}
    >
      <div className="mx-auto w-full max-w-[1024px] px-6">
        {(eyebrow || title || sub) && (
          <div className={center ? 'mx-auto max-w-[820px] text-center' : 'max-w-[820px]'}>
            {eyebrow && (
              <p className="text-[17px] font-[600] tracking-[-0.01em]" style={{ color: C.blueHi }}>
                {eyebrow}
              </p>
            )}
            {title && (
              <h2
                id={`${id}-title`}
                className="mt-3 text-[clamp(1.9rem,4vw,3rem)] font-[600] leading-[1.08] tracking-[-0.022em]"
                style={{ color: C.ink }}
              >
                {title}
              </h2>
            )}
            {sub && (
              <p className="mt-5 text-[16px] leading-[1.55] sm:text-[18px]" style={{ color: C.muted }}>
                {sub}
              </p>
            )}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

export function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="h-full rounded-[20px] p-6" style={{ background: C.panel, boxShadow: SHADOW.card }}>
      <h3 className="text-[16px] font-[600] tracking-[-0.01em]" style={{ color: C.ink }}>
        {title}
      </h3>
      <div className="mt-2 text-[13.5px] leading-[1.6]" style={{ color: C.muted }}>
        {children}
      </div>
    </div>
  );
}
