'use client';

/**
 * components/BackButton.js
 *
 * Bouton « Retour » (chevron, cible tactile de 44 px) en haut des écrans.
 *
 * Il fait comme le bouton retour du téléphone : il revient à l'écran
 * précédent de l'appli (router.back()). Mais si l'écran a été ouvert
 * directement (lien partagé, appli lancée depuis l'écran d'accueil, page
 * rechargée), il n'y a pas d'écran précédent dans l'appli : router.back()
 * ferait sortir de l'appli. On va alors vers `fallbackHref`.
 *
 * Pour savoir s'il y a un écran précédent, <NavigationTracker /> (placé une
 * fois dans app/layout.js) note les écrans visités depuis l'ouverture.
 *
 * Props :
 *   fallbackHref {string}  écran ouvert s'il n'y a pas d'écran précédent ('/' par défaut)
 *   label        {string}  texte lu par les lecteurs d'écran ('Retour' par défaut)
 *   className    {string}  couleur et position ('-ml-2.5 text-ink' par défaut :
 *                          chevron aligné sur la marge de l'écran)
 *
 * Utilisation : <BackButton fallbackHref="/hangar" />
 */

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeftIcon } from '@/components/icons';

// Écrans visités depuis l'ouverture de l'appli (perdu au rechargement, ce qui
// est voulu : après un rechargement, on ne sait plus ce qu'il y avait avant).
const visited = [];

/** Note chaque changement d'écran. À placer une seule fois, dans app/layout.js. */
export function NavigationTracker() {
  const pathname = usePathname();

  useEffect(() => {
    // Retour sur l'écran d'avant (bouton retour du téléphone ou BackButton) :
    // on le retire de la liste au lieu de l'ajouter.
    if (visited.length > 1 && visited[visited.length - 2] === pathname) {
      visited.pop();
    } else if (visited[visited.length - 1] !== pathname) {
      visited.push(pathname);
    }
  }, [pathname]);

  return null;
}

export default function BackButton({ fallbackHref = '/', label = 'Retour', className = '-ml-2.5 text-ink' }) {
  const router = useRouter();

  function goBack() {
    if (visited.length > 1) router.back();
    else router.push(fallbackHref);
  }

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label={label}
      className={`flex h-11 w-11 shrink-0 items-center justify-center ${className}`}
    >
      <ChevronLeftIcon className="h-6 w-6" />
    </button>
  );
}
