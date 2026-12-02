'use client'; // les écrans d'erreur de Next sont des Client Components

/**
 * app/error.js — écran d'erreur de toute l'appli
 *
 * Affiché à la place d'une page qui plante (au lieu de l'écran anglais de
 * Next.js). La barre de navigation reste visible (elle est dans le layout).
 */

import ErrorScreen from '@/components/ErrorScreen';

export default function Error({ error, retry }) {
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      title="Cette page n’a pas pu s’afficher"
      text="Un problème est survenu. Réessaie, ou reviens à l’accueil."
    />
  );
}
