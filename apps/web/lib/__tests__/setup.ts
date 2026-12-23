/**
 * Test setup: provide a minimal `window` object and mock localStorage
 * so tests can run in Node without touching the real browser storage.
 */

// Provide a global `window` for Node environment (typeof window check in source)
if (typeof globalThis.window === 'undefined') {
  // @ts-ignore - window is not a standard Node global, but we provide it for tests
  globalThis.window = globalThis;
}

const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string): string | null => (store[key] ?? null),
    setItem: (key: string, value: string): void => {
      store[key] = value;
    },
    removeItem: (key: string): void => {
      delete store[key];
    },
    clear: (): void => {
      store = {};
    },
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
  writable: true,
});
