import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SESSION_KEY = 'scs_web_session';
const FIFTEEN_MINUTES = 15 * 60 * 1000;
const REFRESH_EARLY = 60 * 1000;
const RETRY_DELAY = 30 * 1000;

function refreshResponse() {
  return new Response(
    JSON.stringify({ accessToken: 'rotated-access', newRefreshToken: 'rotated-refresh' }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('web auth session refresh lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T12:00:00.000Z'));
    localStorage.clear();
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        accessToken: 'initial-access',
        refreshToken: 'initial-refresh',
        expiresAt: Date.now() + FIFTEEN_MINUTES,
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
    vi.resetModules();
  });

  it('rotates before access-token expiry without requiring user activity', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(refreshResponse())
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const auth = await import('../lib/auth');

    await vi.advanceTimersByTimeAsync(FIFTEEN_MINUTES - REFRESH_EARLY);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/v1/auth/refresh');
    expect(auth.getSession()).toMatchObject({
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
    });
  });

  it('retries a transient refresh failure after the bounded retry delay', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(refreshResponse())
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const auth = await import('../lib/auth');

    await vi.advanceTimersByTimeAsync(FIFTEEN_MINUTES - REFRESH_EARLY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.getSession()?.refreshToken).toBe('initial-refresh');

    await vi.advanceTimersByTimeAsync(RETRY_DELAY);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(auth.getSession()).toMatchObject({
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
    });
  });
});
