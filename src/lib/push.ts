// The web half of the native push bridge.
//
// The APK owns the FCM token; it never posts it itself. This module asks the
// WebView bridge for the token and registers it through the normal authenticated
// API, so the server keeps deriving user, tenant and app from the session.
// Everything here is inert in a browser or when the shell has no Firebase
// configuration: the bridge is absent and no request is made.

import { http } from './http';

export type PushPermission = 'granted' | 'denied' | 'prompt';

export interface PushState {
  supported: boolean;
  permission: PushPermission;
  token: string | null;
}

const STATUS_EVENT = 'fcm-status';
const TOKEN_EVENT = 'fcm-token';
const MESSAGE_EVENT = 'fcm-message';
const TOKEN_KEY = 'mps.push.token';
// Which account this device's FCM token was last registered to. A shared
// device must rotate the token when the account changes, not just re-post it:
// the previous account may still have a message in flight for that token.
const OWNER_KEY = 'mps.push.owner';

interface NativeBridge {
  postMessage: (message: string) => void;
}

function nativeBridge(): NativeBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { myptNative?: NativeBridge };
  return w.myptNative ?? null;
}

export function pushBridgeAvailable(): boolean {
  return nativeBridge() !== null;
}

function ask<T>(type: string, event: string, timeoutMs: number): Promise<T | null> {
  const bridge = nativeBridge();
  if (!bridge || typeof window === 'undefined') return Promise.resolve(null);

  return new Promise<T | null>((resolve) => {
    let settled = false;
    const done = (value: T | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener(event, onEvent);
      window.clearTimeout(timer);
      resolve(value);
    };
    const onEvent = (e: Event) => done((e as CustomEvent<T>).detail ?? null);
    const timer = window.setTimeout(() => done(null), timeoutMs);
    window.addEventListener(event, onEvent);
    try {
      bridge.postMessage(JSON.stringify({ type }));
    } catch {
      done(null);
    }
  });
}

/** Current Firebase/permission state, or null when the bridge does not answer. */
export function getPushState(): Promise<PushState | null> {
  return ask<PushState>('push-status', STATUS_EVENT, 2000);
}

/**
 * Show the Android 13+ prompt. Resolves when the native side reports the
 * result; the user can leave the dialog open, so this waits longer than a
 * status probe.
 */
export function requestPushPermission(): Promise<PushState | null> {
  return ask<PushState>('push-permission', STATUS_EVENT, 120000);
}

export function openPushSettings(): void {
  const bridge = nativeBridge();
  if (!bridge) return;
  try {
    bridge.postMessage(JSON.stringify({ type: 'push-settings' }));
  } catch {
    // Settings is a convenience; the denied state stays visible.
  }
}

function readToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function readOwner(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

/** The token cached for this device, so logout can name it to the server. */
export function getCachedPushToken(): string | null {
  return readToken();
}

function writeToken(token: string, userId: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
    window.localStorage.setItem(OWNER_KEY, userId);
  } catch {
    // Private mode or a full store: registration still succeeded.
  }
}

function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(OWNER_KEY);
  } catch {
    // Nothing to clear.
  }
}

/**
 * Retire this device's FCM token locally. Called after the server confirms the
 * logout, so the tray cannot keep showing the previous account's messages and
 * FCM stops accepting sends to the token this app no longer holds.
 */
export async function forgetPushToken(): Promise<void> {
  clearToken();
  const bridge = nativeBridge();
  if (!bridge) return;
  try {
    bridge.postMessage(JSON.stringify({ type: 'push-forget' }));
  } catch {
    // The server-side revocation already happened; stale tray entries are the
    // only residue and the next account switch cancels them.
  }
}

/**
 * Delete and re-mint the native FCM token. deleteToken invalidates the value
 * the previous account's pending sends were addressed to; getToken returns a
 * fresh one for the account signing in now.
 */
async function rotatePushToken(): Promise<string | null> {
  clearToken();
  const answer = await ask<{ token?: string | null }>('push-reset-token', TOKEN_EVENT, 20_000);
  return answer?.token ?? null;
}

/**
 * Register this device for the signed-in user. Posted on every login even when
 * the token has not changed: the server moves a shared device's token to the
 * current account, which is what stops the previous user's pushes.
 *
 * When the cached token was registered to a different account, rotate it
 * first. Re-posting the old token would move the row, but a send already in
 * flight for the previous account could still land in this device's tray.
 */
export async function registerPushToken(token: string, userId: string): Promise<boolean> {
  if (!token || !userId) return false;
  if (readToken() && readOwner() !== userId) {
    const rotated = await rotatePushToken();
    if (!rotated) return false;
    token = rotated;
  }
  const previous = readToken();
  if (previous && previous !== token) await revokePushToken(previous);
  try {
    await http('/api/v1/devices', {
      method: 'POST',
      body: { token, platform: 'android' },
    });
    writeToken(token, userId);
    return true;
  } catch {
    // Network or validation failure: the next login/mount retries.
    return false;
  }
}

/**
 * Revoke this device. Called when permission is revoked in system settings and
 * when a refreshed token replaces the previous one. Best effort: a failed
 * delete is repaired by the next registration moving the token. Logout does
 * not use this path — it revokes the token inside the logout request.
 */
export async function revokePushToken(token?: string): Promise<void> {
  const target = token ?? readToken();
  if (!target) return;
  if (target === readToken()) clearToken();
  try {
    await http('/api/v1/devices', {
      method: 'DELETE',
      body: { token: target },
      keepalive: true,
    });
  } catch {
    // Logout must not be blocked by a failed revocation.
  }
}

/**
 * Align the server with the device: register when allowed, revoke when the
 * permission was turned off in system settings.
 */
export async function syncPushRegistration(userId: string): Promise<void> {
  if (!userId) return;
  const state = await getPushState();
  if (!state?.supported) return;
  if (state.permission !== 'granted') {
    await revokePushToken();
    return;
  }
  if (state.token) {
    await registerPushToken(state.token, userId);
    return;
  }
  // Logout deliberately deletes the native token. Mint a fresh one now, or
  // this account would get no push until the app is reinstalled.
  const token = await rotatePushToken();
  if (token) await registerPushToken(token, userId);
}

/**
 * Keeps registration in step with the native side for the life of the session:
 * a refreshed token replaces the old one, a foreground message asks the inbox
 * to reload. Returns an unsubscribe function.
 */
export function installPushRegistration(userId: string): () => void {
  if (!userId || !pushBridgeAvailable() || typeof window === 'undefined') return () => {};

  const onToken = (e: Event) => {
    const token = (e as CustomEvent<{ token?: string }>).detail?.token;
    if (token) void registerPushToken(token, userId);
  };
  const onMessage = () => window.dispatchEvent(new Event('mps:push'));

  window.addEventListener(TOKEN_EVENT, onToken);
  window.addEventListener(MESSAGE_EVENT, onMessage);
  void syncPushRegistration(userId);

  return () => {
    window.removeEventListener(TOKEN_EVENT, onToken);
    window.removeEventListener(MESSAGE_EVENT, onMessage);
  };
}
