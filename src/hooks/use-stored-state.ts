import { useCallback, useRef, useSyncExternalStore } from 'react';

import { storage } from '@/utils/storage';

export function useStoredState<T>(key: string, initialValue: T) {
  const initialValueRef = useRef(initialValue);
  const subscribe = useCallback((listener: () => void) => storage.subscribe(key, listener), [key]);
  const getSnapshot = useCallback(() => storage.get(key, initialValueRef.current), [key]);
  const value = useSyncExternalStore(subscribe, getSnapshot, () => initialValueRef.current);

  // La forme fonction part toujours de la dernière valeur enregistrée, même après un long appel réseau.
  const setValue = useCallback((next: T | ((current: T) => T)) => {
    storage.set(key, typeof next === 'function' ? (next as (current: T) => T)(storage.get(key, initialValueRef.current)) : next);
  }, [key]);
  return [value, setValue] as const;
}
