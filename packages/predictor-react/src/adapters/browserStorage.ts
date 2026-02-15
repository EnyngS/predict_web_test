import type { KeyValueStorage } from '@diplom/predictor-core';

type BrowserStorageOptions = {
  namespace?: string;
};

const canUseLocalStorage = () => {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
};

export const createBrowserStorage = (
  options?: BrowserStorageOptions,
): KeyValueStorage => {
  const namespace = options?.namespace?.trim();
  const memory = new Map<string, string>();

  const keyOf = (key: string) => (namespace ? `${namespace}:${key}` : key);

  return {
    getItem(key: string) {
      const namespacedKey = keyOf(key);
      if (canUseLocalStorage()) {
        try {
          return window.localStorage.getItem(namespacedKey);
        } catch {
          return memory.get(namespacedKey) ?? null;
        }
      }
      return memory.get(namespacedKey) ?? null;
    },

    setItem(key: string, value: string) {
      const namespacedKey = keyOf(key);
      if (canUseLocalStorage()) {
        try {
          window.localStorage.setItem(namespacedKey, value);
          return;
        } catch {
          // Fallback to in-memory storage when localStorage is unavailable.
        }
      }
      memory.set(namespacedKey, value);
    },

    removeItem(key: string) {
      const namespacedKey = keyOf(key);
      if (canUseLocalStorage()) {
        try {
          window.localStorage.removeItem(namespacedKey);
        } catch {
          // Ignore localStorage failures.
        }
      }
      memory.delete(namespacedKey);
    },
  };
};