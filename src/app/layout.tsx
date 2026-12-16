import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Cinzel, Inter, JetBrains_Mono } from 'next/font/google';
import { LazyMotion, MotionConfig, domAnimation } from 'framer-motion';
import { PortalAuthProvider } from '@/lib/auth-context';
import { ToastProvider } from '@/lib/toast';
import { FeaturesProvider } from '@/lib/features-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import SentryInit from '@/components/SentryInit';
import PwaInit from '@/components/PwaInit';
import ScrollRestoration from '@/components/ScrollRestoration';
import ViewportProbe from '@/components/dev/ViewportProbe';
import { ThemeProvider } from '@/components/ThemeProvider';
import { GoogleAuthWrapper } from '@/components/GoogleAuthWrapper';
import { NavScrollProvider } from '@/contexts/nav-scroll-context';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

// Variable font: no `weight` so every weight the display scale uses (600–800)
// resolves from the same file. Next's font guide recommends this for variable
// fonts; listing weights would pin the axes.
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  display: 'swap',
});

// The dashboard hero's wordmark is the one serif in the app: a Cinzel gold
// inscription on the onyx billboard, deliberately not a second UI family.
const cinzel = Cinzel({
  subsets: ['latin'],
  weight: '600',
  variable: '--font-cinzel',
  display: 'swap',
});

// Required by the nonce-based CSP, and measured rather than assumed.
//
// A per-request nonce cannot reach a statically prerendered page: its HTML —
// including the inline hydration scripts Next.js emits — is written to disk at
// build time, long before any request exists. With /login prerendered, the
// Report-Only policy in proxy.ts reported 8 inline-script violations per page
// load; with this line, zero. That is the whole cost of removing
// 'unsafe-inline' from script-src, stated plainly:
//
//   every page is now server-rendered per request instead of served from a
//   prebuilt HTML file — more serverless invocations and a slower TTFB.
//
// It is cheap here because nearly every route is an auth-gated client
// component whose real content arrives from the API anyway; the prerendered
// HTML was an empty shell. Delete this line to get static rendering back, and
// expect the inline-script violations to return with it.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  metadataBase: new URL('https://myptstudio.com'),
  title: {
    default: 'MY PT STUDIO — Personal Training Business Management',
    template: '%s | MY PT STUDIO',
  },
  description:
    'MY PT STUDIO — the business management platform for personal trainers. Clients, training, nutrition, progress, payments and analytics, beautifully unified.',
  // No global `alternates.canonical` here, deliberately.
  //
  // It used to say `{ canonical: '/' }`, which every one of the 124 routes
  // inherited — so each URL told a crawler it was really the homepage. That is
  // inert while the whole origin is noindex and actively harmful the moment
  // any of it is not. Canonical is a per-URL statement; it is now declared by
  // the two routes that are actually indexable, beside their `robots` opt-in.
  // The PWA manifest, declared through the Metadata API rather than as a
  // <link> in the <head> below.
  //
  // It was the one metadata field written as raw JSX, and that is exactly what
  // made it un-overridable: a nested layout can merge over a parent's
  // `metadata` export, but it cannot reach into a parent's markup. So every
  // page on the origin was served this manifest, including the Command
  // Center — and installing the console to a home screen produced an icon that
  // opened `start_url: "/"`, i.e. the studio app. The operator installed the
  // page they were looking at and got a different product.
  //
  // Moving it here changes nothing for any existing page: Next emits the same
  // <link rel="manifest" href="/manifest.json">. What it adds is the ability
  // for src/app/(platform)/layout.tsx to declare its own.
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    url: 'https://myptstudio.com',
    siteName: 'MY PT STUDIO',
    type: 'website',
    title: 'MY PT STUDIO — Personal Training Business Management',
    description: 'The business management platform for personal trainers — clients, training, nutrition, progress, payments and analytics, beautifully unified.',
    // The image comes from src/app/opengraph-image.tsx. It used to be listed
    // here as /icon-512.png, a 512×512 app icon cropped into a 1.91:1 card.
  },
  // Only the card type; title and description fall back to the Open Graph
  // values above, which every public route overrides for itself. Declaring
  // them here would leave X showing the homepage copy on /pt-os.
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent' },
  // Default-deny, and the default is the whole point.
  //
  // Nearly every route in this app is authenticated and holds client health
  // data, payment records, revenue and staff HR. Exactly three — `/`, `/pt-os`
  // and `/start-free` (lib/seo-routes.ts) — are marketing. Making noindex the default and requiring a
  // page to opt IN means the failure mode of forgetting is "a marketing page
  // is not indexed" (recoverable, visible in Search Console) rather than
  // "/finance/revenue is in Google" (not recoverable — caches and scrapers
  // keep it).
  //
  // The three opt-ins live in:
  //   src/app/(chrome)/page.tsx              → /
  //   src/app/(bare)/pt-os/page.tsx          → /pt-os
  //   src/app/(bare)/start-free/layout.tsx   → /start-free
  //
  // publicRoutes.seo.test.ts pins that list, so adding another is a deliberate
  // act rather than a side effect. Until this change the default applied with
  // no exceptions at all, so `/` could not be indexed while `sitemap.ts` was
  // advertising it at priority 1.0 — the sitemap invited crawlers to a page
  // whose own meta tag turned them away.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Pinch-zoom is off, by product decision.
  //
  // These two lines were previously REMOVED on purpose, with the note "WCAG
  // 1.4.4: users must be able to resize text". That reasoning was sound and is
  // being overridden knowingly, not by accident, so the trade is written down
  // rather than quietly reversed: an operator running this on a studio iPad
  // kept zooming the layout by brushing the screen with two fingers, and a
  // half-zoomed till screen during a client's payment is its own kind of
  // unusable. Browser-level page zoom (desktop Ctrl +/-, and the OS-level
  // Zoom accessibility setting on iOS/Android) is unaffected by any of this
  // and remains the route for anyone who needs larger text.
  //
  // On their own these do nothing on an iPhone or iPad: Safari has ignored
  // user-scalable and maximum-scale since iOS 10, precisely because sites
  // abused them. They still matter for Android Chrome and desktop touch. The
  // iOS half is handled by /no-zoom.js, and double-tap by touch-action in
  // globals.css — all three are needed, none is sufficient alone.
  maximumScale: 1,
  userScalable: false,
  // iOS auto-zoom on inputs is prevented by ensuring font-size >= 16px on all inputs
  viewportFit: 'cover',
  // themeColor per scheme so the mobile browser chrome matches the app instead
  // of staying white behind a dark UI.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0F172A' },
  ],
  // The app genuinely supports both. Declaring 'light' told the browser to
  // render form controls, scrollbars and autofill in light styling even while
  // the UI was dark.
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning is required, not cosmetic: the pre-paint theme
    // script below deliberately adds the `dark` class to <html> before React
    // hydrates, so the client element legitimately has an attribute the server
    // markup did not. This suppresses the warning for THIS element's attributes
    // only — it does not silence mismatches anywhere else in the tree.
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${jetBrainsMono.variable} ${bricolage.variable} ${cinzel.variable}`}>
      <head>
        {/*
          Theme must be resolved BEFORE first paint. ThemeProvider applies the
          class in a useEffect, which runs after the browser has already painted
          — so a dark-mode user saw a full-page white flash on every load
          (measured: body painted #F8FAFC, then flipped to #0F172A).

          This blocking script is the standard fix: it runs synchronously in
          <head>, before any body content is painted, so the very first frame is
          already correct. It duplicates ThemeProvider's resolution order
          (stored preference wins over the system preference) and is wrapped in
          try/catch because localStorage throws in some privacy modes.

          It is an external file, NOT an inline script, and that is a security
          decision rather than a style one: author-written inline scripts are
          what force 'unsafe-inline' into script-src, and this was the only one
          left in the app. An external file needs only 'self'. The alternative
          — keeping it inline and stamping it with the request nonce — would
          mean calling headers() here, which is more machinery for eight lines
          of theme code.

          Render-blocking on purpose — no async/defer. It must complete before
          the first paint, and it is a handful of bytes served same-origin.
          eslint-disable next line: @next/next/no-sync-scripts exists to stop
          people accidentally blocking render. Here blocking IS the feature —
          a deferred theme script is just the flash of wrong theme all over
          again.
        */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme-init.js" />
        {/*
          Cancels the pinch gesture on iOS, where the viewport meta tag above is
          ignored — see /no-zoom.js. `defer` rather than blocking: unlike the
          theme script this has nothing to do with the first paint, and a
          gesture cannot happen before the page is interactive anyway.
        */}
        <script src="/no-zoom.js" defer />
        {/*
          Catches the browser's install prompt before the app hydrates — see
          /pwa-early.js. Blocking on purpose and tiny: a deferred script can
          miss the event, and then "Install app" never appears.
        */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/pwa-early.js" />
        <meta name="mobile-web-app-capable" content="yes" />
        {/* The manifest link moved to the `metadata` export above so nested
            layouts can override it. See the note there. */}
        {/* Skip-to-content link (Accessibility — Issue #16) */}
        <style>{`.skip-link{position:absolute;top:-999px;left:0;z-index:9999;padding:8px 16px;background:#fff;color:#111;font-weight:600;border-radius:0 0 8px 0;}.skip-link:focus{top:0}`}</style>
      </head>
      <body>
        {/* Issue #17 — noscript fallback: JS is required for auth + face recognition */}
        <noscript>
          <div
            role="alert"
            style={{
              position: 'fixed', inset: 0, zIndex: 9999,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--bg-white)', padding: '24px', textAlign: 'center',
            }}
          >
            <div>
              <strong style={{ fontSize: 20, display: 'block', marginBottom: 8 }}>
                JavaScript Required
              </strong>
              <p style={{ color: 'var(--text-muted)', maxWidth: 400 }}>
                MY PT STUDIO requires JavaScript for authentication and
                face-recognition check-in. Please enable JavaScript in your browser
                settings and reload the page.
              </p>
            </div>
          </div>
        </noscript>

        {/* Skip link for keyboard navigation (WCAG 2.4.1) */}
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        {/*
         * ErrorBoundary is outermost so a throw from AuthProvider's
         * effect still renders the fallback instead of a blank page.
         */}
        <GoogleAuthWrapper clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''}>
          <ErrorBoundary>
            <ThemeProvider>
              <PortalAuthProvider>
                <FeaturesProvider>
                  <ToastProvider>
                    {/*
                     * NavScrollProvider belongs HERE, not inside AppShell.
                     *
                     * Originally because AppShell was rendered by each of ~97
                     * pages rather than from a layout, so it — and everything
                     * it wrapped — remounted on every client-side navigation.
                     * That reset topBar to 'expanded' each time, which
                     * snapped --topbar-h from 32px back to 46px and animated
                     * the header spacer, shifting every page's content down
                     * and then back up on arrival.
                     *
                     * AppShell is a layout now — (chrome)/layout.tsx — so
                     * that particular reason is gone. This one is not: the
                     * member portal never renders AppShell at all, and its
                     * pages would fall back to the context default if the
                     * provider sat inside the staff shell.
                     */}
                    <NavScrollProvider>
                      {/*
                       * reducedMotion="user" is the only thing that reaches
                       * framer-motion for a visitor who asks for less motion.
                       *
                       * globals.css has the standard
                       * `@media (prefers-reduced-motion: reduce)` reset, and
                       * it covers nothing here: it caps animation- and
                       * transition-duration, and framer-motion uses neither.
                       * It animates by writing inline styles from its own
                       * rAF loop, which no CSS rule can cap and no media
                       * query can see. So ~190 `initial={{ opacity: 0, y }}`
                       * mount animations across the app played their full
                       * translate for a user with a vestibular disorder, on
                       * every page, on every navigation.
                       *
                       * This is framer's own mechanism rather than a
                       * workaround: transform and layout animations are
                       * dropped when the OS setting is on, opacity ones are
                       * kept, and anything explicitly opted out with
                       * `reducedMotion: false` at the component level still
                       * runs. Nothing changes for anyone who has not asked
                       * for it.
                       */}
                      <MotionConfig reducedMotion="user">
                        <LazyMotion features={domAnimation}>
                          <SentryInit />
                          <PwaInit />
                          <ScrollRestoration />
                          {children}
                          {/* Renders nothing unless NODE_ENV is not
                              production AND ?vvprobe=1 is in the URL. It is
                              mounted here rather than in AppShell so the
                              member portal, which has no AppShell, can be
                              diagnosed too. */}
                          <ViewportProbe />
                        </LazyMotion>
                      </MotionConfig>
                    </NavScrollProvider>
                  </ToastProvider>
                </FeaturesProvider>
              </PortalAuthProvider>
            </ThemeProvider>
          </ErrorBoundary>
        </GoogleAuthWrapper>
      </body>
    </html>
  );
}
