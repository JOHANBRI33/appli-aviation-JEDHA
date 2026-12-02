'use client'; // les écrans d'erreur de Next sont des Client Components

/**
 * app/ciel/error.js — écran d'erreur de « Le ciel autour de moi »
 *
 * Affiché si la carte plante. Les pannes d'adsb.lol, elles, ne passent pas
 * par ici : CielClient.js les affiche dans un encart au-dessus de la carte.
 */

import ErrorScreen from '@/components/ErrorScreen';

export default function Error({ error, retry }) {
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      title="La carte n’a pas pu s’afficher"
      text="Un problème est survenu pendant l’affichage des avions autour de toi. Réessaie, ou reviens à l’accueil."
    />
  );
}
