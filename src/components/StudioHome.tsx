'use client';
// The `/` route's client half.
//
// It lives in components/ rather than in app/ for one reason: `/` is the only
// route on the origin that a search engine should index, and page-level
// `metadata` can only be exported from a SERVER component. Keeping this file
// as the page made `/` un-indexable without exception — the root layout's
// `robots: { index: false }` applied and nothing could override it.
//
// So app/(chrome)/page.tsx is now a five-line server component that carries the
// metadata and renders this. Nothing about the behaviour below changed in that
// move; it is the same component with the same branches, and a signed-in
// user's tree is identical to what it was.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useAuth } from '@/lib/auth-context';
import Guard from '@/components/Guard';
import LandingPage from '@/components/LandingPage';
import BrandLogo from '@/components/BrandLogo';
import type { PublicLandingData } from '@/lib/public-landing';

// The signed-in dashboard (and the chart library behind it) must not ride in
// the bundle a visitor downloads to read the landing page. next/dynamic gives
// it its own chunk, fetched only when this branch renders; anonymous visitors
// never reach it. Server rendering is left on — the dashboard is a client
// component behind Guard either way, and its first paint should not change.
const PtOsDashboard = dynamic(() => import('@/components/dashboards/PtOsDashboard'));
// Same rule for the install offer: it is only rendered under the signed-in
// dashboard and pulls framer-motion, which the public landing does not need.
const InstallAppCard = dynamic(() => import('@/components/member/InstallAppCard'));

// Must stay comfortably ABOVE the auth bootstrap's own abort timeout
// (auth-context.tsx aborts /api/auth/me at 10s). Both used to be 10s, so they
// raced: auth-context handles a slow or unreachable API by keeping the cached
// session and resolving — the graceful path — while this timer was declaring a
// hard "Connection problem" on the same deadline. Whichever won decided
// whether the user got the app or a dead end. This net is only for auth never
// resolving at all; a slow API is already somebody else's job.
const INIT_TIMEOUT_MS = 20_000;

/**
 * `anonymousHint`: the request carried no session cookie. While the session
 * check is still running, such a request renders the landing page rather than
 * the loading splash, so the server HTML holds the real content. ChromeGate
 * lays the same splash over it until the check answers.
 */
export default function StudioHome({
  anonymousHint = false,
  initialPublicData = null,
}: {
  anonymousHint?: boolean;
  initialPublicData?: PublicLandingData | null;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);

  // This used to bounce every super_admin off the studio dashboard to
  // /platform. It is gone, for two reasons that arrived together.
  //
  // It BREAKS once the Command Center has its own hostname: /platform is not
  // served on the studio's domain any more (see src/proxy.ts), so the redirect
  // sends the operator from a page that works to a 404.
  //
  // And it was already fighting a real workflow. An operator reaches this
  // dashboard deliberately — with the org-switcher pinned to one tenant, to
  // see what that studio sees — and an unconditional redirect made the studio
  // home the one studio page they could not open.
  //
  // Nothing is lost by removing it. Signing in at the Command Center's door
  // lands on the console (SignInScreen routes by portal), and Guard still
  // refuses every studio account at /platform. What the operator no longer has
  // is a redirect deciding, on their behalf, which of the two products they
  // meant to open.

  // 10-second safety net: if auth never resolves, bail out with an error screen
  // instead of spinning forever.
  useEffect(() => {
    if (!loading) return;
    console.debug('[root] auth loading — starting 10s timeout fallback');
    const t = setTimeout(() => {
      console.error('[root] auth init timed out after 10s — showing error screen');
      setTimedOut(true);
    }, INIT_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [loading]);

  if (loading && !timedOut && !(anonymousHint && !user)) {
    return (
      <div
        className="login-shell"
        aria-busy="true"
        role="status"
        style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}
      >
        {/* No "MY PT STUDIO" heading under the mark: the logo artwork already
            carries the wordmark, so the text was the brand name printed twice,
            one above the other. Dropping it lets the mark itself carry the
            screen, which is why it is sized up here. */}
        {/* Flex column rather than text-align on inline-blocks: an inline-block
            sits on a text baseline, so the line box left descender space under
            the mark and nudged the whole group off true centre. */}
        <div
          className="fade-up"
          style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}
        >
          <div style={{ position: 'relative', display: 'flex', marginBottom: '1.75rem' }}>
            <div
              style={{
                position: 'absolute',
                inset: -24,
                borderRadius: '50%',
                background: 'radial-gradient(circle, var(--brand-glow) 0%, transparent 70%)',
                filter: 'blur(14px)',
                animation: 'pulse-glow 1.8s ease-in-out 3 both',
              }}
            />
            <BrandLogo size={140} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', letterSpacing: '2.4px', textTransform: 'uppercase', fontWeight: 700 }}>
            Initialising …
          </div>
        </div>
      </div>
    );
  }

  if (timedOut) {
    return (
      <div
        className="login-shell"
        role="alert"
        style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}
      >
        <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', maxWidth: 380, padding: '0 24px' }} className="fade-up">
          <BrandLogo size={64} />
          <div className="display" style={{ fontSize: 20, marginTop: '1.5rem', marginBottom: 8 }}>
            Connection problem
          </div>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: '1.5rem', lineHeight: 1.6 }}>
            Could not reach the server. Please check your connection and try again.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '10px 24px', borderRadius: 12, border: 'none',
              background: 'var(--brand-lo)', color: '#fff',
              fontSize: 13, fontWeight: 700, cursor: 'pointer',
              letterSpacing: '0.02em',
            }}
          >
            Reload
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LandingPage initialData={initialPublicData} />;
  }

  // The blank frame that paired with the redirect removed above is gone too.
  // With nothing redirecting, holding the page empty for a super_admin would
  // just be a permanently blank dashboard — so the operator gets the studio
  // home, scoped by the API to whichever tenant they have pinned.
  return (
    <Guard>
      <PtOsDashboard />
      {/* Offers the installable app on phones; renders nothing where it cannot.
          Below the day, not above it: on a 390px screen the card took the first
          ~190px and pushed Today's Sessions to ~400px, which is the opposite of
          the today-first order the dashboard itself is built around. */}
      <div className="relative z-[1] mx-auto w-full max-w-7xl py-3">
        <InstallAppCard title="Get the MY PT STUDIO app" />
      </div>
    </Guard>
  );
}
