// A fetch with no timeout waits forever when the connection dies mid-request:
// the spinner never stops and nothing retries. http() bounds each attempt at
// 30s and reports the timeout as a retryable 408, which the error contract
// already translates.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { http } from '@/lib/http';

/** A fetch that hangs until its signal is aborted, like a dead connection. */
function hungFetch(_input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init?.signal;
    if (!signal) { reject(new Error('fetch was called without a signal')); return; }
    if (signal.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = 'http://localhost:5000';
  Object.defineProperty(window, 'location', {
    value: { ...window.location, hostname: 'localhost', pathname: '/' },
    writable: true,
  });
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('http() request timeout', () => {
  it('fails a hung request as a retryable 408 after 30s', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockImplementation(hungFetch);

    const pending = http('/api/hung', { retries: 0 });
    const expectation = expect(pending).rejects.toMatchObject({ status: 408, code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(30_000);

    await expectation;
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries a timed-out GET and succeeds on the next attempt', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch)
      .mockImplementationOnce(hungFetch)
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) } as Response);

    const pending = http<{ ok: boolean }>('/api/flaky', { retries: 1 });
    const expectation = expect(pending).resolves.toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(30_000); // first attempt times out
    await vi.advanceTimersByTimeAsync(300);    // backoff, then the retry answers

    await expectation;
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('treats a caller cancellation as a cancellation, not a timeout', async () => {
    const controller = new AbortController();
    vi.mocked(fetch).mockImplementation(hungFetch);

    const pending = http('/api/cancelled', { signal: controller.signal, retries: 2 });
    const expectation = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();

    await expectation;
    expect(fetch, 'a cancelled request is not retried').toHaveBeenCalledTimes(1);
  });

  it('clears the timeout timer when the request finishes', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(null) } as Response);

    await http('/api/fast');
    expect(vi.getTimerCount()).toBe(0);
  });
});
