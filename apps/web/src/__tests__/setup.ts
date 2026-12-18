import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

/**
 * Vitest setup — polyfill localStorage for jsdom environments where Node.js
 * does not expose it (Node ≥ 22 requires --localstorage-file flag).
 *
 * Vitest globals are disabled, so React Testing Library cannot auto-register
 * its cleanup hook. Explicitly unmount every rendered tree after each test to
 * prevent jsdom/React roots accumulating across files in a reused worker.
 */
afterEach(() => {
  cleanup();
});

if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      get length() { return store.size; },
      key: (i: number) => [...store.keys()][i] ?? null,
    },
    configurable: true,
    writable: true,
  });
}
