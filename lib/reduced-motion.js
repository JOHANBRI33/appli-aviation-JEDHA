/**
 * lib/reduced-motion.js — navigateur
 *
 * usePrefersReducedMotion() : true si l'utilisateur a demandé moins
 * d'animations dans les réglages de son téléphone ou de son ordinateur.
 *
 * Lu avec useSyncExternalStore (la façon recommandée par React de lire une
 * valeur du navigateur) au lieu d'un useEffect + setState, qui faisait
 * dessiner le composant deux fois. Suit aussi un changement de réglage en
 * direct.
 *
 * serverValue : valeur utilisée pendant le rendu sur le serveur, où le
 * réglage n'est pas connu (true : pas d'animation tant qu'on ne sait pas).
 */

import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function getSnapshot() {
  return window.matchMedia(QUERY).matches;
}

export function usePrefersReducedMotion(serverValue = true) {
  return useSyncExternalStore(subscribe, getSnapshot, () => serverValue);
}
