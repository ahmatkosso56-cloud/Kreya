import 'expo-sqlite/localStorage/install';

type Listener = () => void;

const listeners = new Map<string, Set<Listener>>();
const cache = new Map<string, unknown>();

export const storage = {
  get<T>(key: string, defaultValue: T): T {
    if (cache.has(key)) return cache.get(key) as T;

    const rawValue = globalThis.localStorage.getItem(key);
    if (!rawValue) {
      cache.set(key, defaultValue);
      return defaultValue;
    }

    try {
      const value = JSON.parse(rawValue) as T;
      cache.set(key, value);
      return value;
    } catch {
      cache.set(key, defaultValue);
      return defaultValue;
    }
  },

  set<T>(key: string, value: T) {
    cache.set(key, value);
    globalThis.localStorage.setItem(key, JSON.stringify(value));
    listeners.get(key)?.forEach((listener) => listener());
  },

  remove(key: string) {
    cache.delete(key);
    globalThis.localStorage.removeItem(key);
    listeners.get(key)?.forEach((listener) => listener());
  },

  subscribe(key: string, listener: Listener) {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)?.add(listener);
    return () => {
      listeners.get(key)?.delete(listener);
    };
  },
};
