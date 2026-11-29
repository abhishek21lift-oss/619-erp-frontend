import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/http', () => ({ http: vi.fn(async () => ({})) }));

import { http } from '@/lib/http';
import {
  forgetPushToken, getCachedPushToken, getPushState, installPushRegistration, pushBridgeAvailable,
  registerPushToken, requestPushPermission, revokePushToken, syncPushRegistration,
} from '@/lib/push';

const TOKEN_KEY = 'mps.push.token';
const OWNER_KEY = 'mps.push.owner';
const mockHttp = vi.mocked(http);

function bridge() {
  const postMessage = vi.fn();
  (window as Window & { myptNative?: { postMessage: typeof postMessage } }).myptNative = { postMessage };
  return postMessage;
}

function status(detail: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent('fcm-status', { detail }));
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.clearAllMocks();
  mockHttp.mockResolvedValue({} as never);
  window.localStorage.clear();
  delete (window as Window & { myptNative?: unknown }).myptNative;
});

afterEach(() => {
  delete (window as Window & { myptNative?: unknown }).myptNative;
});

describe('native bridge', () => {
  it('is inert in a plain browser', async () => {
    expect(pushBridgeAvailable()).toBe(false);
    await syncPushRegistration('usr-1');
    expect(mockHttp).not.toHaveBeenCalled();
  });

  it('asks the shell for its state and resolves on the event', async () => {
    const postMessage = bridge();
    const pending = getPushState();
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'push-status' }));

    status({ supported: true, permission: 'granted', token: 'tok-1' });
    await expect(pending).resolves.toEqual({ supported: true, permission: 'granted', token: 'tok-1' });
  });

  it('requests the permission through the shell', async () => {
    const postMessage = bridge();
    const pending = requestPushPermission();
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'push-permission' }));

    status({ supported: true, permission: 'denied', token: null });
    await expect(pending).resolves.toMatchObject({ permission: 'denied' });
  });
});

describe('registration lifecycle', () => {
  it('registers a granted device through the authenticated API', async () => {
    bridge();
    const pending = syncPushRegistration('usr-1');
    status({ supported: true, permission: 'granted', token: 'tok-1' });
    await pending;

    expect(mockHttp).toHaveBeenCalledWith('/api/v1/devices', {
      method: 'POST',
      body: { token: 'tok-1', platform: 'android' },
    });
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('tok-1');
    expect(window.localStorage.getItem(OWNER_KEY)).toBe('usr-1');
  });

  it('registers nothing when Firebase is not configured', async () => {
    bridge();
    const pending = syncPushRegistration('usr-1');
    status({ supported: false, permission: 'prompt', token: null });
    await pending;

    expect(mockHttp).not.toHaveBeenCalled();
  });

  it('does not register and revokes the cached token when permission is denied', async () => {
    bridge();
    window.localStorage.setItem(TOKEN_KEY, 'tok-old');
    window.localStorage.setItem(OWNER_KEY, 'usr-1');

    const pending = syncPushRegistration('usr-1');
    status({ supported: true, permission: 'denied', token: 'tok-old' });
    await pending;

    expect(mockHttp).toHaveBeenCalledTimes(1);
    expect(mockHttp).toHaveBeenCalledWith('/api/v1/devices', expect.objectContaining({
      method: 'DELETE',
      body: { token: 'tok-old' },
    }));
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('replaces the previous token before registering a refreshed one', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-old');
    window.localStorage.setItem(OWNER_KEY, 'usr-1');

    await registerPushToken('tok-new', 'usr-1');

    expect(mockHttp.mock.calls.map(([url, opts]) => [url, (opts as { method?: string }).method]))
      .toEqual([
        ['/api/v1/devices', 'DELETE'],
        ['/api/v1/devices', 'POST'],
      ]);
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('tok-new');
  });

  it('re-posts the same token on a second login so the server moves ownership', async () => {
    await registerPushToken('tok-shared', 'usr-1');
    await registerPushToken('tok-shared', 'usr-1');

    const posts = mockHttp.mock.calls.filter(([, opts]) => (opts as { method?: string }).method === 'POST');
    expect(posts).toHaveLength(2);
    const deletes = mockHttp.mock.calls.filter(([, opts]) => (opts as { method?: string }).method === 'DELETE');
    expect(deletes).toHaveLength(0);
  });

  it('retires the previous account’s token before registering a new one', async () => {
    // A shared device: re-posting the old token would move the row, but a send
    // already in flight for the first account could still land in the tray.
    const postMessage = bridge();
    window.localStorage.setItem(TOKEN_KEY, 'tok-first');
    window.localStorage.setItem(OWNER_KEY, 'usr-1');

    const pending = registerPushToken('tok-first', 'usr-2');
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'push-reset-token' }));
    window.dispatchEvent(new CustomEvent('fcm-token', { detail: { token: 'tok-second' } }));
    await expect(pending).resolves.toBe(true);

    expect(mockHttp.mock.calls).toEqual([
      ['/api/v1/devices', { method: 'POST', body: { token: 'tok-second', platform: 'android' } }],
    ]);
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('tok-second');
    expect(window.localStorage.getItem(OWNER_KEY)).toBe('usr-2');
  });

  it('re-mints a token after logout so the next sign-in still gets push', async () => {
    const postMessage = bridge();
    const pending = syncPushRegistration('usr-2');
    status({ supported: true, permission: 'granted', token: null });
    await flush();

    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'push-reset-token' }));
    window.dispatchEvent(new CustomEvent('fcm-token', { detail: { token: 'tok-new' } }));
    await pending;

    expect(mockHttp).toHaveBeenCalledWith('/api/v1/devices', {
      method: 'POST',
      body: { token: 'tok-new', platform: 'android' },
    });
    expect(window.localStorage.getItem(OWNER_KEY)).toBe('usr-2');
  });

  it('forgets the native token on logout so the tray starts clean', async () => {
    const postMessage = bridge();
    window.localStorage.setItem(TOKEN_KEY, 'tok-1');
    window.localStorage.setItem(OWNER_KEY, 'usr-1');

    await forgetPushToken();

    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'push-forget' }));
    expect(getCachedPushToken()).toBeNull();
    expect(window.localStorage.getItem(OWNER_KEY)).toBeNull();
  });

  it('revokes on logout and clears the cached token', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-1');

    await revokePushToken();

    expect(mockHttp).toHaveBeenCalledWith('/api/v1/devices', {
      method: 'DELETE',
      body: { token: 'tok-1' },
      keepalive: true,
    });
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('follows a token refresh while the session is open', async () => {
    const postMessage = bridge();
    const stop = installPushRegistration('usr-1');

    status({ supported: true, permission: 'granted', token: 'tok-1' });
    await flush();
    window.dispatchEvent(new CustomEvent('fcm-token', { detail: { token: 'tok-2' } }));
    await flush();

    const posts = mockHttp.mock.calls
      .filter(([, opts]) => (opts as { method?: string }).method === 'POST')
      .map(([, opts]) => (opts as { body: { token: string } }).body.token);
    expect(posts).toContain('tok-2');
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('tok-2');
    expect(postMessage).toHaveBeenCalled();

    stop();
  });
});
