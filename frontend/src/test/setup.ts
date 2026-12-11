import "@testing-library/jest-dom/vitest";

import { useLocaleStore } from "@/lib/i18n/useLocaleStore";

// Existing tests assert against the English copy. The app now defaults to
// Chinese for first-time users, so pin tests to English here.
useLocaleStore.setState({ locale: "en" });

// Provide a full localStorage mock for Zustand's persist middleware.
// jsdom's localStorage implementation is incomplete in some versions.
const store: Record<string, string> = {};
const localStorageMock: Storage = {
  getItem: (key: string) => store[key] ?? null,
  setItem: (key: string, value: string) => { store[key] = String(value); },
  removeItem: (key: string) => { delete store[key]; },
  clear: () => { Object.keys(store).forEach(k => delete store[k]); },
  get length() { return Object.keys(store).length; },
  key: (i: number) => Object.keys(store)[i] ?? null,
};

Object.defineProperty(globalThis, "localStorage", {
  value: localStorageMock,
  writable: true,
  configurable: true,
});
