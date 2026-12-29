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
    vi.restoreAllMocks();
    localStorage.clear();
    vi.resetModules();
  });

  it('rotates before access-token expiry without requiring user activity', async () => {
    const fetchMock = vi.fn().mockResolvedValue(refreshResponse());
    vi.stubGlobal('fetch', fetchMock);
    const auth = await import('../lib/auth');

    await vi.advanceTimersByTimeAsync(FIFTEEN_MINUTES - REFRESH_EARLY);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/v1/auth/refresh');
    expect(auth.getSession()).toMatchObject({
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
    });
  });

  it('caps proactive timers for sessions with far-future expirations', async () => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        accessToken: 'initial-access',
        refreshToken: 'initial-refresh',
        expiresAt: Date.parse('2999-01-01T00:00:00.000Z'),
      }),
    );
    const timeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    await import('../lib/auth');

    expect(timeoutSpy).toHaveBeenCalledWith(expect.any(Function), 2_147_483_647);
    expect(timeoutSpy.mock.calls.every(([, delay]) => Number(delay) <= 2_147_483_647)).toBe(true);
  });

  it('retries a transient refresh failure after the bounded retry delay', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(refreshResponse());
    vi.stubGlobal('fetch', fetchMock);
    const auth = await import('../lib/auth');

    await vi.advanceTimersByTimeAsync(FIFTEEN_MINUTES - REFRESH_EARLY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.getSession()?.refreshToken).toBe('initial-refresh');

    await vi.advanceTimersByTimeAsync(RETRY_DELAY);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(auth.getSession()).toMatchObject({
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
    });
  });

  it('serializes refresh-token rotation across tabs with Web Locks', async () => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        accessToken: 'initial-access',
        refreshToken: 'initial-refresh',
        expiresAt: Date.now() - 1,
      }),
    );

    // Model two independently loaded tabs sharing the browser lock manager
    // and localStorage. The second tab must re-read the winner's rotated token.
    let lockTail = Promise.resolve();
    const lockRequest = vi.fn(async (_name: string, callback: () => Promise<unknown>) => {
      const previous = lockTail;
      let release!: () => void;
      lockTail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        return await callback();
      } finally {
        release();
      }
    });
    vi.stubGlobal('navigator', { locks: { request: lockRequest } });

    const fetchMock = vi.fn().mockResolvedValue(refreshResponse());
    vi.stubGlobal('fetch', fetchMock);

    const firstTab = await import('../lib/auth');
    vi.resetModules();
    const secondTab = await import('../lib/auth');

    const [firstSession, secondSession] = await Promise.all([
      firstTab.refreshSession(),
      secondTab.refreshSession(),
    ]);

    expect(lockRequest).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(firstSession.refreshToken).toBe('rotated-refresh');
    expect(secondSession.refreshToken).toBe('rotated-refresh');
  });

  it('refreshes when a throttled background tab regains focus after expiry', async () => {
    const fetchMock = vi.fn().mockResolvedValue(refreshResponse());
    vi.stubGlobal('fetch', fetchMock);
    // Simulate a background tab whose proactive timer was throttled past expiry.
    // Capture and invoke only this module instance's listener. Earlier tests
    // reset modules but cannot unregister their anonymous window listeners.
    const addEventListener = vi.spyOn(window, 'addEventListener');
    const auth = await import('../lib/auth');
    const focusListener = addEventListener.mock.calls
      .find(([type]) => type === 'focus')?.[1] as EventListener | undefined;
    expect(focusListener).toBeDefined();

    vi.setSystemTime(Date.now() + FIFTEEN_MINUTES);
    // jsdom defaults to a hidden document; focus refresh intentionally runs
    // only when the tab is visible, so model the browser returning to foreground.
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    focusListener?.(new Event('focus'));
    // The listener intentionally does not await refreshSession; flush the
    // async fetch/JSON/persistence chain before asserting the rotated session.
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/v1/auth/refresh');
    expect(auth.getSession()).toMatchObject({
      accessToken: 'rotated-access',
      refreshToken: 'rotated-refresh',
    });
  });

  it('adopts a session rotated by another tab through the storage event', async () => {
    const auth = await import('../lib/auth');
    const rotated = {
      accessToken: 'other-tab-access',
      refreshToken: 'other-tab-refresh',
      expiresAt: Date.now() + FIFTEEN_MINUTES,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(rotated));

    window.dispatchEvent(new StorageEvent('storage', {
      key: SESSION_KEY,
      newValue: JSON.stringify(rotated),
      oldValue: JSON.stringify({
        accessToken: 'initial-access',
        refreshToken: 'initial-refresh',
        expiresAt: Date.now() + FIFTEEN_MINUTES,
      }),
    }));

    expect(auth.getSession()).toMatchObject(rotated);
  });

});
