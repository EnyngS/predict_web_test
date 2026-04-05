import type { KeyValueStorage } from '../storage';

type BrowserStorageOptions = {
  namespace?: string;
};

type LocalStorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const getLocalStorage = (): LocalStorageLike | null => {
  try {
    const candidate = globalThis as {
      window?: { localStorage?: LocalStorageLike };
    };
    return candidate.window?.localStorage ?? null;
  } catch {
    return null;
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
      const storage = getLocalStorage();
      if (storage) {
        try {
          return storage.getItem(namespacedKey);
        } catch {
          return memory.get(namespacedKey) ?? null;
        }
      }

      return memory.get(namespacedKey) ?? null;
    },

    setItem(key: string, value: string) {
      const namespacedKey = keyOf(key);
      const storage = getLocalStorage();
      if (storage) {
        try {
          storage.setItem(namespacedKey, value);
          return;
        } catch {
          // Fallback to in-memory storage when localStorage is unavailable.
        }
      }

      memory.set(namespacedKey, value);
    },

    removeItem(key: string) {
      const namespacedKey = keyOf(key);
      const storage = getLocalStorage();
      if (storage) {
        try {
          storage.removeItem(namespacedKey);
        } catch {
          // Ignore localStorage failures.
        }
      }

      memory.delete(namespacedKey);
    },
  };
};
