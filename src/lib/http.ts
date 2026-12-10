// src/lib/http.ts
//
// Hardened fetch wrapper. apiBase() is LAZY — evaluated at call time,
// not at module init — to prevent SSR crashes when the env var is absent.
//
// Adds:
//   - Typed ApiError with status + code
//   - In-flight request deduplication (no double-fetch on rapid mounts)
//   - In-memory cache with per-call TTL (idempotent GETs only)
//   - AbortSignal support so unmounting cancels the request
//   - A request timeout, so a hung connection fails instead of spinning forever
//   - Tiny exponential backoff retry for network blips on GET
//   - Global 401 handler: fires a 'session-expired' CustomEvent instead of
//     hard-navigating via window.location.href. AuthProvider listens to this
//     event, clears state, and uses the Next.js router for a soft redirect.

import { SESSIONLESS_PAGES } from './public-paths';
import { clearCachedUser } from './session-cache';
import { portalForPage, type PagePortal } from './portals';

// A fetch with no timeout waits indefinitely (browsers default to ~300s). The
// backend bounds its own work — 20s statement timeout — so 30s leaves room for
// a slow-but-alive response while turning a dead connection into a retryable
// 408 rather than a spinner that never stops.
const REQUEST_TIMEOUT_MS = 30_000;

export function apiBase(): string {
  if (typeof window === 'undefined') {
    // SSR: use the configured URL directly (server-to-server, no proxy needed)
    const raw = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
    return raw;
  }

  const hostname = window.location.hostname;

  // Any non-localhost hostname is the deployed app, served from the VPS behind
  // nginx. nginx routes myptstudio.com to the frontend container and that
  // container's Next.js rewrite forwards /api/* to the backend, so a
  // same-origin relative URL works and needs no CORS.
  //
  // Note this path CANNOT carry a WebSocket: the Next.js rewrite hop does not
  // proxy an Upgrade. See wsBase() below.
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    return '';
  }

  // Local development (web browser on localhost)
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) {
    throw new Error(
      '[619-erp] NEXT_PUBLIC_API_URL is not set. ' +
      'Copy .env.example to .env.local and set NEXT_PUBLIC_API_URL=http://localhost:5000'
    );
  }
  return raw;
}

/**
 * The WebSocket origin, derived from `NEXT_PUBLIC_API_URL`.
 *
 * ── Why this is not simply `apiBase()` ──────────────────────────────────────
 *
 * Ordinary API calls go same-origin and are forwarded by the frontend
 * container's Next.js rewrite. That hop is an HTTP proxy and does NOT carry a
 * WebSocket Upgrade, so `wss://myptstudio.com/...` would be dropped before it
 * ever reached nginx. A WebSocket has to address the backend directly:
 *
 *   API calls   browser → nginx → frontend container → rewrite → backend
 *   WebSocket   browser → nginx ────────────────────────────────→ backend
 *
 * Both hostnames resolve to the same VPS; nginx routes on the Host header.
 *
 * ── One source of truth ─────────────────────────────────────────────────────
 *
 * The scheme is swapped rather than read from a second variable, so a domain
 * change is one env edit and the two can never disagree. https → wss, http →
 * ws, which also means a plaintext dev backend does not silently get asked for
 * a secure socket.
 *
 * Returns '' when nothing is configured; callers treat that as "no realtime
 * transport available" and stay on polling rather than guessing a URL.
 */
export function wsBase(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  if (raw.startsWith('https://')) return `wss://${raw.slice('https://'.length)}`;
  if (raw.startsWith('http://')) return `ws://${raw.slice('http://'.length)}`;
  // A protocol-relative or bare host. Infer from how the page itself was
  // loaded: a secure page cannot open an insecure socket, and browsers block it.
  if (typeof window !== 'undefined') {
    return `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${raw.replace(/^\/\//, '')}`;
  }
  return '';
}

// ──────────────────────────────────────────────────────────────────────
//  ApiError
// ──────────────────────────────────────────────────────────────────────
// Phase 1 — Contract consolidation (F-08 / CROSS_REPO_ARCHITECTURE §3):
// Standard response contract for all domain routes (A/B/C/D). Callers may assume:
// { message: string; code?: string; payload?: unknown; status: number }
// This class and its usage across pt-os/*, progress/*, workout-log/* should remain
// consistent; new routes must use this shape, not invent alternate error structures.
export class ApiError extends Error {
  status: number;
  code?: string;
  payload?: unknown;

  constructor(message: string, status: number, code?: string, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }

  get isAuth()      { return this.status === 401; }
  get isForbidden() { return this.status === 403; }
  get isNotFound()  { return this.status === 404; }
  get isServer()    { return this.status >= 500; }
}

// ──────────────────────────────────────────────────────────────────────
//  In-flight deduplication + in-memory cache
// ──────────────────────────────────────────────────────────────────────
const inflight = new Map<string, Promise<unknown>>();
interface CacheEntry { data: unknown; expiresAt: number; }
const cache    = new Map<string, CacheEntry>();

// ──────────────────────────────────────────────────────────────────────
//  Options
// ──────────────────────────────────────────────────────────────────────
export interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?:        unknown;
  ttl?:         number;
  cacheMs?:     number;
  retries?:     number;
  signal?:      AbortSignal;
  skipAuth?:    boolean;
  /**
   * Send this request as the operator's platform session, even while an
   * impersonation token is in sessionStorage. Used only by the session-end /
   * revoke calls: an impersonation token is TENANT-audience and the control
   * plane refuses it, so exiting a session must deliberately step out of the
   * impersonated identity rather than carrying it.
   */
  asPlatform?:  boolean;
}

/**
 * The identity header EVERY authenticated call to the API must carry.
 *
 * While impersonating, the Bearer token IS the identity (that studio's
 * trainer). Otherwise the session cookie is the identity and nothing is added.
 *
 * There is deliberately no tenant header. The platform org-switcher used to
 * send `x-org-id` so a super_admin could point requests at any studio; the
 * backend no longer reads that header anywhere on the tenant plane, and the
 * platform operator is refused there outright — the one sanctioned way into a
 * studio is impersonation, which is audited. The organization always comes
 * off the authenticated account, server-side.
 *
 * ── Why this is exported ───────────────────────────────────────────────────
 *
 * Two call sites cannot go through http()/httpSSE() and must not therefore go
 * without these headers:
 *
 *   lib/ai-stream.ts        needs the raw Response body to render tokens as
 *                           they arrive; httpSSE() buffers the whole stream.
 *   enroll/page.tsx         needs a Blob for the enrolment PDF.
 *
 * Both previously called fetch() directly and sent no Bearer token, so while
 * impersonating the call ran as the operator rather than as the studio being
 * impersonated.
 *
 * Exported rather than copied so there is one definition of "who am I acting
 * as" — api-transport.test.ts fails the build if a new direct fetch() to /api
 * appears without it.
 */
export function tenantAuthHeaders(): Record<string, string> {
  const portal = currentPortal();
  const imp = getImpersonation();
  return {
    // Which door this tab is standing at. The server uses it to choose the
    // cookie namespace; it is never an authorization fact. The unified door
    // names none: the cookies present decide, so a member is restored there.
    ...(portal === 'unified' ? {} : { 'X-Portal': portal }),
    ...(imp ? { Authorization: `Bearer ${imp.token}` } : {}),
  };
}

function currentPortal(): PagePortal {
  if (typeof window === 'undefined') return 'trainer';
  return portalForPage(window.location.pathname);
}

// ──────────────────────────────────────────────────────────────────────
//  Impersonation: a super_admin can enter a studio as its trainer. The
//  platform mints a short-lived READ-ONLY access token; we send it as a
//  Bearer header (which the backend reads BEFORE the cookie), so the
//  operator's own super-admin cookie session stays intact underneath.
//  Exiting is just clearing the token — no re-login. Stored in
//  sessionStorage so it never outlives the tab.
// ──────────────────────────────────────────────────────────────────────
export const IMPERSONATION_KEY = '619_impersonation';

export type StoredImpersonation = {
  token: string;
  readonly: boolean;
  /** The account being acted as. */
  accountId: string;
  accountName: string;
  orgId: string;
  orgName: string;
  orgLogo?: string | null;
  /** The server-side session row this token belongs to (migration 285). */
  sessionId?: string;
  /** Why the operator entered. Shown in the banner and stored on the session. */
  reason?: string;
  /** The row's expiry, so the banner can count down without decoding the JWT. */
  expiresAt?: string;
  /**
   * Where "exit impersonation" goes back to — the Command Center the operator
   * started from.
   *
   * Captured at hand-off rather than read from configuration, so the studio
   * app never has to know the console's address. It is the console that knows
   * where it is, and it says so on the way out.
   *
   * Absent on a same-origin hand-off, where '/platform' is still right.
   */
  returnTo?: string;
};

/**
 * The cross-origin hand-off.
 *
 * sessionStorage is scoped to an ORIGIN. Once the Command Center lives on
 * admin.myptstudio.com and the studio app on myptstudio.com, an impersonation
 * token written by the console is simply not there when the studio app looks
 * for it — the operator would land on a studio home as themselves, see a 403
 * on every panel, and have nothing on screen explaining why.
 *
 * So the console passes it in the URL FRAGMENT. A fragment is never sent to
 * the server: it does not reach nginx's access log, the Next.js server, or any
 * Referer header — which matters, because the payload contains a live access
 * token. The alternatives are worse in exactly that way; a query string would
 * put the token in two log files before the page rendered.
 *
 * Consumed lazily, from getImpersonation(), rather than by a bootstrap
 * component. That removes the ordering problem entirely: whoever asks first —
 * AuthProvider, the banner, an API call — consumes it, and there is no window
 * in which a request goes out before the token has been picked up.
 */
const HANDOFF_PARAM = 'imp';

/**
 * Is `token` an impersonation token for `orgId`?
 *
 * The fragment is attacker-controllable: anybody can send a studio user a link
 * to `/#imp=…`. Checking only the payload's shape meant any account's own
 * access token was accepted as an "impersonation". The victim's tab then ran
 * as the attacker's account under a banner naming whatever studio the link
 * said, and Exit followed the link's `returnTo`, including `javascript:`
 * (Command Center audit 2026-09-28, CC-1).
 *
 * Only the platform mints tokens with an `imp` claim
 * (super-admin/impersonation.js), so requiring one, for the same studio as
 * the payload, refuses every token an attacker can obtain for themselves.
 * This decodes without verifying: the signature is still the API's job on
 * every request. The check only decides whether this tab adopts the token.
 */
function isImpersonationTokenFor(token: string, orgId: string): boolean {
  const part = token.split('.')[1];
  if (!part) return false;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=')));
    const imp = claims && typeof claims === 'object' ? claims.imp : null;
    return Boolean(imp && typeof imp === 'object' && imp.org != null && String(imp.org) === orgId);
  } catch {
    return false;
  }
}

/**
 * Where "exit impersonation" may send the browser.
 *
 * The console only ever sets `${its own origin}/platform`, so anything that is
 * not an http(s) URL whose path is /platform is refused and falls back to the
 * same-origin '/platform'. That rules out `javascript:`, `data:` and any
 * other page a crafted hand-off could name. Applied where the value is USED
 * as well as where it is stored, because sessionStorage outlives this check.
 */
export function safeImpersonationReturnTo(returnTo: unknown): string {
  if (typeof returnTo !== 'string' || !returnTo) return '/platform';
  try {
    const u = new URL(returnTo);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '/platform';
    if (u.username || u.password) return '/platform';
    if (u.pathname !== '/platform' && !u.pathname.startsWith('/platform/')) return '/platform';
    return u.toString();
  } catch {
    return '/platform';
  }
}

function consumeHandoff(): StoredImpersonation | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash || !hash.includes(`${HANDOFF_PARAM}=`)) return null;
  try {
    const encoded = new URLSearchParams(hash.replace(/^#/, '')).get(HANDOFF_PARAM);
    if (!encoded) return null;
    const json = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const parsed = JSON.parse(json) as StoredImpersonation;
    // Shape check before trusting it. The fragment is attacker-controllable —
    // anybody can send a link — so a malformed or partial payload is dropped.
    if (!parsed || typeof parsed.token !== 'string' || typeof parsed.orgId !== 'string') return null;
    // And the token must be a real impersonation token for that studio, or a
    // link carrying someone's ordinary session would be adopted as one (CC-1).
    if (!isImpersonationTokenFor(parsed.token, parsed.orgId)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      return null;
    }
    if (parsed.returnTo !== undefined) parsed.returnTo = safeImpersonationReturnTo(parsed.returnTo);
    sessionStorage.setItem(IMPERSONATION_KEY, JSON.stringify(parsed));
    // Strip it so the token is not left in the address bar, in the back/forward
    // history, or in whatever the operator pastes into a support ticket next.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    window.dispatchEvent(new CustomEvent('impersonation-changed'));
    return parsed;
  } catch { return null; }
}

/** Encode an impersonation for the fragment hand-off. */
export function encodeImpersonationHandoff(s: StoredImpersonation): string {
  return btoa(JSON.stringify(s)).replace(/\+/g, '-').replace(/\//g, '_');
}

export function getImpersonation(): StoredImpersonation | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(IMPERSONATION_KEY);
    if (raw) return JSON.parse(raw) as StoredImpersonation;
  } catch { /* fall through to the hand-off below */ }
  return consumeHandoff();
}

export function setImpersonation(s: StoredImpersonation): void {
  try { sessionStorage.setItem(IMPERSONATION_KEY, JSON.stringify(s)); } catch { /* noop */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('impersonation-changed'));
}

export function clearImpersonation(): void {
  try { sessionStorage.removeItem(IMPERSONATION_KEY); } catch { /* noop */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('impersonation-changed'));
}

/**
 * End the server-side session before the tab navigates away.
 *
 * Deliberately a raw fetch with `keepalive: true`: the banner navigates to the
 * console immediately after this, and a normal request would be cancelled by
 * that navigation, leaving the row open until its TTL. It runs as the
 * operator's PLATFORM session (the impersonation token is TENANT-audience and
 * the control plane refuses it), which is why it sends X-Portal and no
 * Authorization header. Failures are swallowed — exiting locally is more
 * important than a network round trip, and the TTL still closes the row.
 */
export function endImpersonationOnServer(sessionId: string): void {
  if (typeof window === 'undefined' || !sessionId) return;
  const BASE = (() => { try { return apiBase(); } catch { return ''; } })();
  try {
    void fetch(`${BASE}/api/platform/impersonation/sessions/${encodeURIComponent(sessionId)}/end`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'X-Portal': 'platform', 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => {});
  } catch { /* noop */ }
}

function isFormDataBody(body: unknown): body is FormData {
  return typeof FormData !== 'undefined' && body instanceof FormData;
}

function serializeBody(body: unknown): BodyInit | undefined {
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'string') return body;
  if (
    isFormDataBody(body) ||
    body instanceof Blob ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer
  ) {
    return body;
  }
  return JSON.stringify(body);
}

// ──────────────────────────────────────────────────────────────────────
//  Global 401 handler + token refresh
// ──────────────────────────────────────────────────────────────────────
let _redirecting = false;

/** Reset the redirect lock — called by AuthProvider after login() succeeds. */
export function resetRedirectLock(): void {
  _redirecting = false;
}

// Imported, not re-declared. This previously read
// `['/', '/login', '/reset-password']` and omitted every token link but one,
// so a client on /client/activate saw the page for half a second and was then
// redirected to /login — with the ?token= dropped, destroying the credential.
// See src/lib/public-paths.ts for why there is now a single source.
const PUBLIC_CLIENT_PATHS: readonly string[] = SESSIONLESS_PAGES;

function handleUnauthorized(): void {
  if (typeof window === 'undefined' || _redirecting) return;
  if (PUBLIC_CLIENT_PATHS.includes(window.location.pathname)) return;
  _redirecting = true;
  // Imported, not re-declared. This used to remove '619_user_v2' from
  // localStorage while AuthProvider was writing '619_user_minimal_v3' to
  // sessionStorage — wrong key, wrong store, so a 401 left the previous
  // person's identity cached and the next mount painted as them.
  clearCachedUser();
  window.dispatchEvent(new CustomEvent('session-expired'));
}

// A frozen/expired studio (HTTP 402 SUBSCRIPTION_INACTIVE) is sent to the
// subscription screen. Guarded so it never loops while already there.
function handleSubscriptionInactive(): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname.startsWith('/subscription')) return;
  window.location.href = '/subscription';
}

// In-flight refresh promises — deduplicates concurrent 401 retries. Keyed per
// portal: two doors can be renewing at once, and one door's result must not
// answer for the other's session.
const _refreshPromises = new Map<PagePortal, Promise<boolean>>();

// Renew the access token via the rotating refresh-token cookie. Resilient to
// transient failures: a 401 means the refresh token is genuinely gone (give up
// → the caller logs out), but a network error, a 5xx, or a 409
// REFRESH_IN_PROGRESS is treated as transient — a free-tier backend cold-start,
// or another tab winning the rotation a millisecond earlier — and retried with
// backoff so a momentary blip doesn't force a full re-login. Do not make all
// 4xx terminal: the 409 exists so the losing tab retries with the cookie the
// winner just set instead of signing the browser out.
function tryRefreshToken(): Promise<boolean> {
  const portal = currentPortal();
  const existing = _refreshPromises.get(portal);
  if (existing) return existing;
  const BASE = (() => { try { return apiBase(); } catch { return ''; } })();
  const promise = (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(`${BASE}/api/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: portal === 'unified' ? {} : { 'X-Portal': portal },
        });
        if (r.ok) return true;
        if (r.status === 401 || r.status === 403) return false; // truly unauthenticated
        // 5xx / other → transient, fall through to retry
      } catch { /* network error (e.g. cold start) → retry */ }
      if (attempt < 2) await new Promise((res) => setTimeout(res, 600 * 2 ** attempt));
    }
    return false;
  })().finally(() => { _refreshPromises.delete(portal); });
  _refreshPromises.set(portal, promise);
  return promise;
}

/** Proactively renew the session (access token) — called on an interval and on
 *  tab re-focus by the auth provider so long-open sessions never lapse. */
export function refreshSession(): Promise<boolean> {
  return tryRefreshToken();
}

// ──────────────────────────────────────────────────────────────────────
//  Core
// ──────────────────────────────────────────────────────────────────────
async function fetchOnce<T>(url: string, init: RequestInit): Promise<T> {
  const external = init.signal as AbortSignal | undefined;
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  // Chain the caller's signal so unmount cancellation still works, then race
  // the fetch against the timeout.
  if (external?.aborted) controller.abort();
  else external?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, { ...init, signal: controller.signal });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      let code: string | undefined;
      let payload: unknown;
      try {
        payload = await res.json();
        if (payload && typeof payload === 'object') {
          const p = payload as Record<string, unknown>;
          const errField = p.error;
          if (errField && typeof errField === 'object') {
            const nested = errField as Record<string, unknown>;
            msg  = (nested.message ?? msg) as string;
            code = nested.code as string | undefined;
          } else {
            msg  = (p.message ?? p.error ?? msg) as string;
            code = p.code as string | undefined;
          }
        }
      } catch { /* ignore parse error */ }

      // 402 = the studio's subscription/trial has lapsed — bounce to the
      // subscription screen (which stays reachable via the backend allowlist).
      if (res.status === 402 && code === 'SUBSCRIPTION_INACTIVE') handleSubscriptionInactive();

      // 401 handling is done by http() after attempting a token refresh — not here
      throw new ApiError(msg, res.status, code, payload);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  } catch (err) {
    // The timer fired, not the caller: a 408 is the status the error contract
    // already translates to "took too long, retryable". A caller's abort is
    // rethrown untouched so cancellation never looks like a timeout.
    if (!external?.aborted && controller.signal.aborted && !(err instanceof ApiError)) {
      throw new ApiError('The server took too long to respond. Try again.', 408, 'TIMEOUT');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    external?.removeEventListener('abort', onAbort);
  }
}

export async function http<T = unknown>(
  path: string,
  options: FetchOptions = {},
): Promise<T> {
  const BASE = apiBase();
  const url  = path.startsWith('http') ? path : `${BASE}${path}`;
  const method = (options.method ?? 'GET').toUpperCase();

  const ttl = options.ttl ?? options.cacheMs;

  const body = serializeBody(options.body);
  const isMultipart = isFormDataBody(options.body);
  const imp = getImpersonation();
  const portal = currentPortal();
  const headers: Record<string, string> = {
    ...(!isMultipart && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...tenantAuthHeaders(),
    ...(options.headers as Record<string, string> | undefined),
  };

  // A platform-plane call (ending or revoking an impersonation session) must
  // be authorised by the operator's platform cookie, not by the tenant-
  // audience impersonation Bearer. Keep the shared portal rule, then drop the
  // Bearer so the platform guard sees the operator rather than the studio.
  if (options.asPlatform) {
    headers['X-Portal'] = 'platform';
    delete headers.Authorization;
  }

  // The impersonated identity scopes results, so it must be part of the GET
  // cache key — otherwise entering or exiting impersonation would serve the
  // previous identity's cached data. The portal is part of it for the same
  // reason: one tab can stand at more than one door, and a trainer's cached
  // list must not be served to the member screen.
  const cacheKey = method === 'GET' ? `${portal}|${imp ? `imp:${imp.accountId}` : ''}|${url}` : '';

  if (cacheKey && ttl) {
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) return hit.data as T;
  }

  const init: RequestInit = {
    ...options,
    method,
    headers,
    credentials: 'include',
    signal: options.signal,
    body,
  };

  // ── In-flight GET de-duplication, and the one case it must not cover ─────
  //
  // Sharing one promise between concurrent callers of the same GET is right
  // for the common case: three components mounting at once should cost one
  // request. It is WRONG the moment a caller brings its own AbortSignal,
  // because the shared promise then carries that caller's cancellation to
  // everybody else. The second caller does not get a slow request — it gets a
  // rejected one, for a reason that has nothing to do with it.
  //
  // That is not hypothetical. AuthProvider passes a signal and aborts it in
  // its effect cleanup. Under StrictMode (and on any Fast Refresh) the
  // provider mounts, cleans up and remounts: the remount asked for
  // /api/auth/me, was handed the promise the FIRST mount had just cancelled,
  // saw it reject, concluded there was no session and sent a signed-in person
  // to /login with a valid cookie in the jar. Nothing retried, because from
  // http()'s point of view the request had already been made.
  //
  // So: a request carrying a signal neither joins the map nor writes to it.
  // It is its own request, cancellable by its own owner and nobody else.
  const shareable = method === 'GET' && cacheKey !== '' && !options.signal;

  if (shareable) {
    const existing = inflight.get(cacheKey);
    if (existing) return existing as Promise<T>;
  }

  const maxRetries = method === 'GET' ? (options.retries ?? 2) : 0;
  let attempt = 0;

  const doFetch = async (): Promise<T> => {
    try {
      const result = await fetchOnce<T>(url, init);
      if (cacheKey && ttl) {
        const now = Date.now();
        for (const [key, entry] of cache) if (entry.expiresAt <= now) cache.delete(key);
        if (cache.size >= 100) {
          const oldest = cache.keys().next();
          if (!oldest.done) cache.delete(oldest.value);
        }
        cache.set(cacheKey, { data: result, expiresAt: now + ttl });
      }
      return result;
    } catch (err) {
      // A 408 is either our own timeout or the server saying "try again"; it is
      // transient like a network error, so it earns the same GET retry. Every
      // other ApiError is a real answer and is thrown immediately.
      if (err instanceof ApiError && err.status !== 408) throw err;
      // A cancelled request is not a flaky one. Retrying it re-enters fetch
      // with the same aborted signal, so it fails again immediately — three
      // attempts and ~900ms of backoff to arrive at the answer we already had.
      if ((init.signal as AbortSignal | undefined)?.aborted) throw err;
      if (attempt < maxRetries) {
        attempt++;
        await new Promise(r => setTimeout(r, 300 * 2 ** (attempt - 1)));
        return doFetch();
      }
      throw err;
    } finally {
      // Only a request that PUT itself in the map may take itself out. Keyed
      // on cacheKey alone, a signal-bearing request evicted the shared entry
      // some other caller was still waiting on.
      if (shareable) inflight.delete(cacheKey);
    }
  };

  // Wrap doFetch with 401→refresh→retry logic (skipAuth skips the refresh attempt)
  const doFetchWithRefresh = async (): Promise<T> => {
    try {
      return await doFetch();
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) throw err;

      // An impersonation token can't be refreshed via the operator's cookie
      // (that would refresh the super-admin, not the studio trainer). A 401 here
      // means the read-only session expired — exit impersonation cleanly and
      // let the UI drop back to the platform.
      //
      // `asPlatform` is the deliberate exception: ending a session must use the
      // operator's platform cookie, so a 401 on that call is a real platform
      // auth failure and must not clear the studio-side state first.
      if (getImpersonation() && !options.asPlatform) {
        clearImpersonation();
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('impersonation-expired'));
        throw err;
      }

      if (options.skipAuth) { handleUnauthorized(); throw err; }

      const refreshed = await tryRefreshToken();
      if (!refreshed) { handleUnauthorized(); throw err; }

      // One retry after successful token refresh
      try {
        return await doFetch();
      } catch (retryErr) {
        if (retryErr instanceof ApiError && retryErr.status === 401) handleUnauthorized();
        throw retryErr;
      }
    }
  };

  const promise = doFetchWithRefresh();
  if (shareable) inflight.set(cacheKey, promise as Promise<unknown>);
  return promise;
}

export default http;

// ──────────────────────────────────────────────────────────────────────
//  SSE helper — for endpoints that stream Server-Sent Events while the
//  AI processes, then emit a final `data: {"type":"done",...}` event.
//  Reads the full SSE body as text, skips keepalive lines, parses the
//  "done" event, and returns its payload with the same shape as http().
// ──────────────────────────────────────────────────────────────────────
export async function httpSSE<T = unknown>(
  path: string,
  options: FetchOptions = {},
): Promise<T> {
  const BASE = apiBase();
  const url  = path.startsWith('http') ? path : `${BASE}${path}`;
  const method = (options.method ?? 'POST').toUpperCase();

  const body = serializeBody(options.body);
  const isMultipart = isFormDataBody(options.body);
  const headers: Record<string, string> = {
    ...(!isMultipart && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...tenantAuthHeaders(),
    ...(options.headers as Record<string, string> | undefined),
  };

  const init: RequestInit = {
    ...options,
    method,
    headers,
    credentials: 'include',
    signal: options.signal,
    body,
  };

  const doFetch = async (): Promise<T> => {
    const res = await fetch(url, init);

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      let code: string | undefined;
      let payload: unknown;
      try {
        payload = await res.json();
        if (payload && typeof payload === 'object') {
          const p = payload as Record<string, unknown>;
          const errField = p.error;
          if (errField && typeof errField === 'object') {
            const nested = errField as Record<string, unknown>;
            msg  = (nested.message ?? msg) as string;
            code = nested.code as string | undefined;
          } else {
            msg  = (p.message ?? p.error ?? msg) as string;
            code = p.code as string | undefined;
          }
        }
      } catch { /* ignore */ }
      throw new ApiError(msg, res.status, code, payload);
    }

    const text = await res.text();
    for (const line of text.split('\n')) {
      if (!line.startsWith('data: ')) continue;
      const jsonStr = line.slice('data: '.length).trim();
      if (!jsonStr) continue;
      let event: Record<string, unknown>;
      try { event = JSON.parse(jsonStr); } catch { continue; }
      if (event.type === 'error') {
        throw new ApiError((event.message as string) ?? 'AI generation failed', 500);
      }
      if (event.type === 'done') {
        return event as unknown as T;
      }
    }

    throw new ApiError('No result received from AI generation', 500);
  };

  try {
    return await doFetch();
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;
    if (options.skipAuth) { handleUnauthorized(); throw err; }
    const refreshed = await tryRefreshToken();
    if (!refreshed) { handleUnauthorized(); throw err; }
    try {
      return await doFetch();
    } catch (retryErr) {
      if (retryErr instanceof ApiError && retryErr.status === 401) handleUnauthorized();
      throw retryErr;
    }
  }
}
