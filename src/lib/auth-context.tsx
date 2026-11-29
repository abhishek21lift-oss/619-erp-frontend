'use client';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { clearAllDrafts, clearDraftsOutside, draftScopeFor, DraftScopeContext } from '@/hooks/useAutoSaveDraft';
import { api, type User, http } from './api';
import { resetRedirectLock, refreshSession, clearImpersonation } from './http';
import { forgetPushToken, getCachedPushToken, installPushRegistration } from './push';
import { deviceAuthSign } from './device-auth';
// Minimal non-sensitive user fields cached in sessionStorage (cleared on tab
// close); the full user, email included, stays in memory only. The key and its
// accessors live in session-cache.ts rather than here because http.ts clears
// this same cache on a 401 — and while each side declared its own constant,
// the two had drifted onto different keys in different stores.
import { readCachedUser, writeCachedUser, clearCachedUser } from './session-cache';
import { signInPathFor } from './public-paths';
import { portalForPage, portalForRole, type PagePortal } from './portals';
import type { Role } from './roles';
export type { Role } from './roles';

interface Ctx {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, mfaCode?: string, portal?: PagePortal) => Promise<void>;
  loginWithGoogle: (credential: string, portal?: PagePortal) => Promise<User>;
  linkGoogle: (credential: string, password: string, portal?: PagePortal) => Promise<User>;
  loginWithPasskey: (email?: string) => Promise<void>;
  /**
   * Android shell only: sign a fresh server challenge with the phone's
   * Keystore key, after a strong biometric. The account is selected by the
   * device credential, so no email is involved.
   */
  loginWithDevice: (deviceId: string, portal?: PagePortal) => Promise<void>;
  logout: () => Promise<void>;
  /**
   * Merge fields into the signed-in user — the photo or studio logo just
   * uploaded on My Profile — so the top bar and sidebar change at once rather
   * than on the next sign-in.
   */
  updateUser: (patch: Partial<User>) => void;
}

const AuthContext = createContext<Ctx>({
  user: null,
  loading: true,
  login: async () => {},
  loginWithGoogle: async () => { throw new Error('AuthProvider is not mounted'); },
  linkGoogle: async () => { throw new Error('AuthProvider is not mounted'); },
  loginWithPasskey: async () => {},
  loginWithDevice: async () => {},
  logout: async () => {},
  updateUser: () => {},
});

// Drop the cached minimal user so the next full-page load re-resolves identity
// from /api/auth/me instead of flashing the previous (e.g. super-admin) user.
// Used when starting/exiting impersonation so the operator is re-identified as
// the studio admin (and vice-versa) without a stale-role flash.
export function clearCachedAuthUser(): void {
  clearCachedUser();
}

const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle timeout

/**
 * The non-sensitive fields kept across a hard refresh, so the shell paints the
 * studio's logo and the trainer's photo at once instead of flashing initials.
 * One writer, so a field added here reaches every path that caches.
 */
function cacheable(u: User): string {
  return JSON.stringify({
    id: u.id, name: u.name, role: u.role,
    // The studio's id, not a name or contact detail: drafts are filed under
    // user + studio (useAutoSaveDraft), and a hard refresh must find them.
    organization_id: u.organization_id ?? null,
    organization_name: u.organization_name, organization_logo_url: u.organization_logo_url,
    is_founder: u.is_founder, founder_number: u.founder_number, avatar_url: u.avatar_url ?? null,
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,    setUser]    = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  // Which door this tab is standing at. The provider is keyed on it by
  // PortalAuthProvider, so this is constant for the lifetime of one mount.
  const portal = portalForPage(usePathname() ?? '');

  // If the user explicitly logged in during this session, skip me() result
  const loggedInRef = useRef(false);
  const initDone    = useRef(false);

  // ── Internal session reset (shared by the public logout() and the
  //    session-expired event listener below) ─────────────────────────────
  //
  // Local state only. The public logout() asks the server first and refuses
  // to clear anything if that request failed, so a user whose network dropped
  // can retry instead of being told they signed out while the cookie and the
  // device token are still live.
  const _clearSession = useCallback(function () {
    loggedInRef.current = false;
    setUser(null);
    clearCachedUser();
    // Unsent assessment drafts are client health data; they do not outlive
    // the session that typed them.
    clearAllDrafts();
    // An impersonation token OUTLIVES the cookie it was minted under, because
    // it is a Bearer token in sessionStorage and logout only clears the cookie.
    // http.ts sends that Bearer whenever it is present, and the backend reads
    // Authorization BEFORE the cookie (middleware/auth.js:77-82) — so the next
    // person to sign in on this tab would have every request resolved as the
    // operator's impersonated session instead of themselves.
    //
    // Reported exactly that way: a Command Centre operator viewed a studio
    // read-only, logged out, signed back in with the trainer's credentials,
    // and the tab was still the Command Centre.
    clearImpersonation();
  }, []);

  // Native push registration follows the signed-in account. In a browser the
  // bridge is absent and this is a no-op; in the shell it posts the FCM token
  // on every login, so a shared device moves to the current user instead of
  // continuing to alert the one before them.
  const signedInUserId = user?.id ?? null;
  useEffect(() => {
    if (!signedInUserId) return;
    return installPushRegistration(signedInUserId);
  }, [signedInUserId]);

  useEffect(() => {
    // Guard against React StrictMode double-invocation: if already initialised,
    // skip — but we must reset the flag in the cleanup so a genuine remount
    // (e.g. HMR) restarts the flow and doesn't leave loading=true forever.
    if (initDone.current) return;
    initDone.current = true;

    // Restore cached user immediately — avoids blank flash on hard refresh.
    // Only id + name + role are persisted; email and other PII stay in memory.
    const cachedRaw = portal === 'unified' ? null : readCachedUser(portal);
    let cachedUser: User | null = null;
    if (cachedRaw) {
      try {
        const partial = JSON.parse(cachedRaw) as { id: string; name: string; role: string; organization_id?: string | null; organization_name?: string | null; organization_logo_url?: string | null; is_founder?: boolean; founder_number?: number | null; avatar_url?: string | null };
        // founder_number is cached alongside the name for the same reason the
        // name is: without it the badge pops in a beat after every hard
        // refresh, which for a permanent mark of status reads as a glitch.
        // Not PII — it is displayed publicly on the studio page.
        cachedUser = { id: partial.id, name: partial.name, role: partial.role as any, email: '', organization_id: partial.organization_id ?? null, organization_name: partial.organization_name ?? null, organization_logo_url: partial.organization_logo_url ?? null, is_founder: partial.is_founder ?? false, founder_number: partial.founder_number ?? null, avatar_url: partial.avatar_url ?? null };
      } catch { if (portal === 'unified') clearCachedUser(); else clearCachedUser(portal); }
    }
    if (cachedUser) setUser(cachedUser);


    // Silently validate the session cookie with the server.
    // Rules:
    //   - 401 / 403  → token is genuinely invalid, clear everything
    //   - network / timeout / 5xx → keep cached session (Render cold start, etc.)
    //   - If login() already completed before me() returns, ignore me() result
    //     entirely — the fresh login data is the source of truth.
    const ac = new AbortController();
    // Two different things abort this request and they must not be confused.
    //
    // A TIMEOUT abort means nothing more is coming, so the splash has to end
    // and the cached session (if any) stands. A CLEANUP abort means this
    // provider is being torn down and — because the cleanup also resets
    // initDone — re-initialised a moment later, with a fresh request. Letting
    // the cancelled one resolve `loading` publishes "no session" from an
    // answer nobody received.
    //
    // That is not theoretical. React's StrictMode mounts, cleans up and
    // remounts every effect in development; a signed-in person opening a deep
    // link in a fresh tab has no cached user in sessionStorage to fall back
    // on, so the aborted me() set loading=false with user=null, Guard read
    // that as "not signed in", and the browser was sent to /login while a
    // perfectly valid session cookie sat in the jar. It reproduces anywhere
    // the provider remounts — Fast Refresh does it too — and it fails in the
    // worst possible direction: it signs a person out of a session they have.
    let timedOut = false;
    const meTimeout = setTimeout(() => { timedOut = true; ac.abort(); }, 10_000);

    http<{ user: User | null; legacy?: boolean }>('/api/auth/me', { signal: ac.signal })
      .then(async (res) => {
        if (loggedInRef.current) return;
        let answer = res;

        // A session minted before the per-portal cookies has no cookie for
        // this door. Ask the server to migrate it once; it refuses unless the
        // legacy session belongs to this portal, so visiting another door
        // cannot sign that user out of it.
        if (!answer?.user && answer?.legacy) {
          const renewed = await refreshSession();
          if (renewed && !loggedInRef.current && !ac.signal.aborted) {
            answer = await http<{ user: User | null }>('/api/auth/me', { signal: ac.signal });
          }
        }
        if (loggedInRef.current) return;

        if (answer?.user) {
          const u = answer.user as User;
          setUser(u);
          // The cache is keyed by the account's real portal, never by the
          // unified page: a restored member must land in the member cache.
          const actual = portalForRole(u.role);
          if (actual) writeCachedUser(cacheable(u), actual);
        } else {
          setUser(null);
          if (portal === 'unified') clearCachedUser(); else clearCachedUser(portal);
        }
      })
      .catch((err: unknown) => {
        if (loggedInRef.current) return;
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) {
          setUser(null);
          clearCachedUser();
        }
        // All other errors (network, timeout, 5xx): keep cached session silently
      })
      .finally(() => {
        clearTimeout(meTimeout);
        // See the comment on `timedOut` above: a cleanup-abort has a successor
        // request on the way and must not answer for it.
        if (ac.signal.aborted && !timedOut) return;
        if (!loggedInRef.current) setLoading(false);
      });

    return () => {
      // Cleanup: abort the in-flight request and reset the guard so a genuine
      // remount (StrictMode second pass or HMR) restarts initialisation.
      clearTimeout(meTimeout);
      ac.abort();
      initDone.current = false;
    };
  }, [portal]);

  // Where to send somebody who has just stopped being signed in. There are two
  // sign-in pages and each refuses the other's accounts, so a client dropped on
  // /login is shown a door that will not open for them.
  const backToSignIn = useCallback(function () {
    router.replace(signInPathFor(window.location.pathname));
  }, [router]);

  useEffect(() => {
    function onSessionExpired() {
      // The server already considers this session dead, so there is nothing to
      // ask it to revoke. Retire the native token locally anyway: otherwise the
      // tray keeps showing this account's messages after the next person signs
      // in.
      void forgetPushToken();
      _clearSession();
      backToSignIn();
    }
    window.addEventListener('session-expired', onSessionExpired);
    return () => window.removeEventListener('session-expired', onSessionExpired);
  }, [_clearSession, backToSignIn]);

  // Proactive session keep-alive. The access token lives ~15 min; renew it
  // every 12 min while logged in so a long-open tab never starts failing, and
  // renew immediately when the tab is brought back to the foreground (covers
  // laptop sleep / backgrounded tabs where timers are throttled). This also
  // keeps a free-tier backend warm, avoiding cold-start logouts. Background
  // 401s here are harmless — the reactive path already handles a dead session.
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => { refreshSession().catch(() => {}); }, 12 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshSession().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user]);

  // Idle session timeout
  useEffect(() => {
    if (!user) return;
    let idleTimer: ReturnType<typeof setTimeout>;
    function resetIdleTimer() {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        void forgetPushToken();
        _clearSession();
        backToSignIn();
      }, SESSION_TIMEOUT_MS);
    }
    // Include mousemove so simply using the app (not just clicking) counts as
    // activity — avoids surprise logouts while reading or watching a client.
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll', 'mousemove'];
    events.forEach(e => window.addEventListener(e, resetIdleTimer, { passive: true }));
    resetIdleTimer();
    return () => {
      clearTimeout(idleTimer);
      events.forEach(e => window.removeEventListener(e, resetIdleTimer));
    };
  }, [user, _clearSession, backToSignIn]);

  const updateUser = useCallback(function (patch: Partial<User>): void {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const actual = portalForRole(next.role);
      if (actual) writeCachedUser(cacheable(next), actual);
      return next;
    });
  }, [portal]);

  /**
   * Take on a freshly authenticated identity.
   *
   * Extracted because the three sign-in paths — password, Google, passkey —
   * each carried their own copy of these lines, and a copy is where a fix goes
   * missing. The impersonation clear below is exactly such a fix: adding it to
   * one login and not the other two would have left the bug reachable through
   * whichever path nobody tested.
   */
  const _adoptSession = useCallback(function (u: User): User {
    resetRedirectLock();
    loggedInRef.current = true;
    // Signing in is a new identity, whatever this tab was doing before. A
    // leftover impersonation Bearer would override the cookie just issued —
    // the backend prefers Authorization over the cookie — so the new user
    // would silently operate as the previous operator's impersonated session.
    // Logout clears this too; both, because a session can expire without a
    // logout ever running.
    clearImpersonation();
    // A new identity cannot read anyone else's drafts (they are scoped), and
    // it should not leave them on this device either: a session that ended
    // without a logout — a closed tab, an expired cookie — never purged them.
    const scope = draftScopeFor(u);
    if (scope) clearDraftsOutside(scope); else clearAllDrafts();
    setUser(u);
    const actual = portalForRole(u.role);
    if (actual) writeCachedUser(cacheable(u), actual);
    setLoading(false);
    return u;
  }, [portal]);

  const login = useCallback(async function (
    email: string, password: string, mfaCode?: string, portal?: PagePortal,
  ): Promise<void> {
    const data = await api.auth.login(email, password, mfaCode, portal);
    _adoptSession(data.user);
  }, [_adoptSession]);

  const loginWithGoogle = useCallback(async function (
    credential: string, portal?: PagePortal,
  ): Promise<User> {
    const data = await api.auth.googleLogin(credential, portal);
    return _adoptSession(data.user);
  }, [_adoptSession]);

  const linkGoogle = useCallback(async function (
    credential: string, password: string, portal?: PagePortal,
  ): Promise<User> {
    const data = await api.auth.googleLink({ credential, password, portal });
    return _adoptSession(data.user);
  }, [_adoptSession]);

  const loginWithPasskey = useCallback(async function (email?: string): Promise<void> {
    const data = await api.webauthn.loginVerify(
      { authentication: await (async () => {
        const opts = await api.webauthn.loginOptions({ email });
        // Dynamic import keeps this hook SSR-safe
        const { default: doAuth } = await import('./webauthn-passkey-auth');
        return doAuth(opts);
      })() }
    );
    _adoptSession(data.user as User);
  }, [_adoptSession]);

  const loginWithDevice = useCallback(async function (
    deviceId: string, portal?: PagePortal,
  ): Promise<void> {
    // A fresh challenge per tap: a consumed or expired one must never be
    // replayed, and the server refuses a second signature over the same value.
    const opts = await api.deviceAuth.loginOptions({ deviceId });
    const signature = await deviceAuthSign(`MPS-DEVICE-LOGIN-V1\n${opts.challenge}`);
    const data = await api.deviceAuth.loginVerify({
      deviceId, challenge: opts.challenge, signature, portal,
    });
    _adoptSession(data.user as User);
  }, [_adoptSession]);

  const logout = useCallback(async function (): Promise<void> {
    // Order matters. The server must revoke the refresh session and the device
    // token while it can still authenticate the cookie; clearing local state
    // first would leave both live and turn a failed request into a silent
    // "logged out" that the next notification contradicts.
    const deviceToken = getCachedPushToken();
    try {
      await api.auth.logout(deviceToken ?? undefined);
    } catch (err) {
      // A 401 means the session is already gone — there is nothing left to
      // revoke; finish locally. Any other failure keeps the user signed in so
      // they can retry rather than believing the device is clean when it isn't.
      if ((err as { status?: number })?.status !== 401) throw err;
    }
    // The server has revoked the row. Now retire the token in the app itself:
    // deleteToken stops already-in-flight FCM sends and cancelAll clears the
    // tray, so the next account on this device starts clean.
    await forgetPushToken();
    _clearSession();
    backToSignIn();
  }, [_clearSession, backToSignIn]);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, linkGoogle, loginWithPasskey, loginWithDevice, logout, updateUser }}>
      <DraftScopeContext.Provider value={draftScopeFor(user)}>
        {children}
      </DraftScopeContext.Provider>
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

/**
 * One provider per door.
 *
 * Trainer, member and platform sessions can now coexist in one browser, but
 * one tab still renders one door at a time. Keying the provider on the portal
 * remounts it when a tab crosses doors, so no cached identity or in-flight
 * /me answer from the previous door can paint for a frame on the new one.
 */
export function PortalAuthProvider({ children }: { children: React.ReactNode }) {
  const portal = portalForPage(usePathname() ?? '');
  return <AuthProvider key={portal}>{children}</AuthProvider>;
}
