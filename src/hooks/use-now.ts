import { useSyncExternalStore } from 'react';

// Une seule horloge partagée par tous les écrans, qui ne tourne que si quelqu’un l’écoute.
let now = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((notify) => notify());
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) { clearInterval(timer); timer = undefined; }
  };
}

const snapshot = () => now;

/** Heure actuelle, mise à jour chaque seconde : pour les comptes à rebours. */
export function useNow() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

// Lu une fois à l’ouverture de l’écran, sans le faire redessiner chaque seconde.
function subscribeOnce() {
  now = Date.now();
  return () => undefined;
}

/** Heure à l’ouverture de l’écran : pour proposer des dates, sans compte à rebours. */
export function useNowOnce() {
  return useSyncExternalStore(subscribeOnce, snapshot, snapshot);
}
