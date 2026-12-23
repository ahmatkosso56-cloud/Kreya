import { useCallback, useEffect, useState } from 'react';

/**
 * Charge une liste depuis l’API et indique l’état du chargement.
 * `key` identifie la donnée demandée (compte, filtre…) ; `null` désactive l’appel.
 */
export function useRemoteLoad<T>(key: string | null, load: () => Promise<T>, onLoaded: (value: T) => void) {
  const [result, setResult] = useState<{ key: string; error: string | null } | null>(null);
  const [version, setVersion] = useState(0);
  const requestKey = key === null ? null : `${key}#${version}`;

  useEffect(() => {
    if (requestKey === null) return;
    let active = true;
    void load()
      .then((value) => { if (active) { onLoaded(value); setResult({ key: requestKey, error: null }); } })
      .catch((caught) => { if (active) setResult({ key: requestKey, error: caught instanceof Error ? caught.message : 'Chargement impossible.' }); });
    return () => { active = false; };
    // `load` et `onLoaded` dépendent uniquement de `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { isLoading: requestKey !== null && result?.key !== requestKey, error: result?.key === requestKey ? result.error : null, reload };
}
