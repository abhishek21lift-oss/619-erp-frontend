// The API-route forwarder must not wait forever.
//
// `proxyToBackend` sits between a browser request and the Express backend. With
// no signal on the upstream fetch, a backend that accepts the connection and
// then stops talking holds the Next route handler open for as long as the
// socket lives. The backend has its own 20s statement timeout, so anything
// still unanswered after 30s is not a slow query — it is a dead upstream, and
// the gateway should say so (504) instead of hanging or claiming the backend
// refused the connection (502).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

process.env.NEXT_PUBLIC_API_URL = 'http://backend.test';

const { proxyToBackend } = await import('@/lib/proxy');

const req = () => new NextRequest('http://localhost/api/settings/gym?x=1');

function fetchThatFails(name: string, message: string) {
  return vi.fn(async () => {
    throw Object.assign(new Error(message), { name });
  });
}

describe('proxyToBackend', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('bounds the upstream fetch and reports a timeout as 504', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = fetchThatFails('TimeoutError', 'The operation was aborted');
    vi.stubGlobal('fetch', fetchMock);

    const res = await proxyToBackend(req(), '/api/settings/gym');

    expect(res.status).toBe(504);
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('still reports an unreachable backend as 502', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', fetchThatFails('TypeError', 'fetch failed'));

    const res = await proxyToBackend(req(), '/api/settings/gym');

    expect(res.status).toBe(502);
  });
});
