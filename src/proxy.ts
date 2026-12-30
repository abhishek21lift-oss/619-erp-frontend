import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { decodeProtectedHeader, importSPKI, jwtVerify } from 'jose';
import { buildReportOnlyCsp } from '@/lib/security-headers';
import {
  SESSIONLESS_PAGES,
  isMetadataImagePath,
  isVerificationFile,
  signInPathFor,
} from '@/lib/public-paths';
import { accessCookieName, portalForPage } from '@/lib/portals';

const PUBLIC_ASSET_PREFIXES: string[] = [
  '/_next',
  '/api/health',
  '/api/auth',
  '/models',
  '/favicon.ico',
  '/manifest.json',
  '/platform-manifest.json',
  '/member-manifest.json',
  // The service worker and the page it shows offline. Both must load with no
  // session: the worker installs on the sign-in page, and offline there is none.
  '/sw.js',
  '/pwa-early.js',
  '/offline.html',
  '/theme-init.js',
  '/no-zoom.js',
  '/sitemap.xml',
  '/robots.txt',
  '/llms.txt',
  // Digital Asset Links for the Android Trusted Web Activities. Google's
  // verifier fetches this with no session; a 307 to /login fails the app.
  '/.well-known',
  '/icons',
  '/images',
];

export function isPublicProxyPath(pathname: string): boolean {
  return isPublicPath(pathname);
}

function isPublicPath(pathname: string): boolean {
  // Sessionless pages are exact routes, not prefixes: `/start-free` is public
  // while every authenticated page under another segment stays gated.
  if ((SESSIONLESS_PAGES as readonly string[]).includes(pathname)) return true;

  // The social-preview images those pages declare. Without this the og:image
  // URL resolves to a redirect to /login.
  if (isMetadataImagePath(pathname)) return true;

  // Search-engine ownership proof. It used to 307 to /login, so the crawler
  // sent to verify the domain never saw the token.
  if (isVerificationFile(pathname)) return true;

  return PUBLIC_ASSET_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + '/') || pathname.startsWith(p + '?')
  );
}

function makeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

function withReportOnlyCsp(req: NextRequest): NextResponse {
  const nonce = makeNonce();
  const csp = buildReportOnlyCsp(process.env, nonce, process.env.CSP_REPORT_URI);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('Content-Security-Policy-Report-Only', csp);
  return res;
}

function redirectToLogin(req: NextRequest, deleteTokenCookie = false): NextResponse {
  const loginUrl = req.nextUrl.clone();
  const { pathname } = req.nextUrl;
  const signIn = signInPathFor(pathname);
  loginUrl.pathname = signIn;
  if (pathname !== '/' && pathname !== signIn) {
    loginUrl.searchParams.set('redirect', pathname);
  }
  const res = NextResponse.redirect(loginUrl);
  if (deleteTokenCookie) {
    // Only this door's cookie. The other doors' sessions are still valid and
    // a failed check on one of them must not sign the browser out everywhere.
    const pagePortal = portalForPage(pathname);
    // A unified page has no cookie namespace of its own; it is never gated here.
    if (pagePortal !== 'unified') res.cookies.delete(accessCookieName(pagePortal));
    res.cookies.delete('token'); // pre-namespace mirror
  }
  return res;
}

const HOST_NEUTRAL_PREFIXES = [
  '/_next', '/api', '/models', '/icons', '/images', '/favicon.ico',
  '/manifest.json', '/platform-manifest.json', '/theme-init.js', '/no-zoom.js',
  '/sitemap.xml', '/robots.txt',
];

export function commandCenterHost(): string | null {
  const h = process.env.COMMAND_CENTER_HOST;
  return h ? h.trim().toLowerCase() : null;
}

export function requestHost(req: NextRequest): string {
  const raw = req.headers.get('host') ?? '';
  return raw.split(':')[0].trim().toLowerCase();
}

export function isCommandCenterPath(pathname: string): boolean {
  return pathname === '/platform'
    || pathname.startsWith('/platform/')
    || pathname === '/platform-login';
}

export function isHostNeutralPath(pathname: string): boolean {
  return HOST_NEUTRAL_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + '/')
  );
}

function notFound(): NextResponse {
  // A direct 404, not a rewrite to /_not-found. The rewrite made Next fetch
  // the page from itself; behind nginx with X-Forwarded-Proto: https that
  // self-fetch used https against the plain-HTTP server and failed with
  // EPROTO (500), and without the header the rewritten path was gated again
  // and redirected to /login. A host-mismatch means "not here" and nothing
  // more, so it should not reach routing, auth or rendering at all.
  return new NextResponse('Not Found', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}

function normalizePem(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/\\n/g, '\n');
}

// Imported public keys cached by PEM; the map key also makes test/env changes
// pick up a fresh key instead of reusing a stale one.
const publicKeyCache = new Map<string, ReturnType<typeof importSPKI>>();

async function verifyAccessToken(token: string): Promise<boolean> {
  let alg: string | undefined;
  try {
    alg = decodeProtectedHeader(token).alg;
  } catch {
    return false;
  }

  if (alg === 'RS256') {
    const pem = normalizePem(process.env.JWT_PUBLIC_KEY);
    if (!pem) return false;
    try {
      let key = publicKeyCache.get(pem);
      if (!key) {
        key = importSPKI(pem, 'RS256');
        publicKeyCache.set(pem, key);
      }
      await jwtVerify(token, await key, { algorithms: ['RS256'] });
      return true;
    } catch {
      return false;
    }
  }

  // Legacy deployment still signing HS256: only usable while JWT_SECRET is
  // configured. Once removed from the frontend env, HS256 tokens are refused.
  if (alg === 'HS256') {
    const secret = process.env.JWT_SECRET;
    if (!secret) return false;
    try {
      await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ['HS256'] });
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const ccHost = commandCenterHost();
  if (ccHost && !isHostNeutralPath(pathname)) {
    const onCommandCenter = requestHost(req) === ccHost;
    if (onCommandCenter !== isCommandCenterPath(pathname)) {
      return notFound();
    }
  }

  // `/member-login` is a compatibility alias for the unified door. Redirect it
  // here, not in the page: a redirect() thrown under the root loading boundary
  // streams a 200 + meta refresh, and old bookmarks/installed shells need a
  // real 307.
  if (pathname === '/member-login') {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    url.searchParams.set('redirect', '/member/dashboard');
    return NextResponse.redirect(url);
  }

  if (isPublicPath(pathname)) {
    return withReportOnlyCsp(req);
  }

  // One cookie namespace per door, so a tab standing at /member is judged by
  // the member session even while a trainer session lives in the same browser.
  // The bare `token` is the pre-namespace mirror and the migration fallback.
  const pagePortal = portalForPage(pathname);
  // `/login` and `/start-free` are sessionless, so they never reach here. A
  // neutral page that somehow did has no namespace of its own.
  const portal = pagePortal === 'unified' ? null : pagePortal;
  const token =
    (portal ? req.cookies.get(accessCookieName(portal))?.value : undefined) ??
    req.cookies.get('token')?.value ??
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();

  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return redirectToLogin(req);
  }

  if (await verifyAccessToken(token)) {
    return withReportOnlyCsp(req);
  }
  // No key configured or verification failed — refuse authentication rather
  // than falling back to expiry-only validation. The real auth is the backend
  // cookie anyway; this proxy runs before the Next.js rewrite, so nothing is
  // lost by requiring a valid signature.
  return redirectToLogin(req, true);
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon\\.ico|models|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|avif|woff2|woff|ttf|otf)).*)',
  ],
};
