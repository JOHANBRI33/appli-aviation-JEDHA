/**
 * components/HomeLogoLink.js
 *
 * Logo Flight Hunter en haut à droite d'un écran : le toucher ramène à
 * l'accueil. Utilisé sur Rechercher et Shows & meetings.
 *
 * Pour montrer qu'il se touche :
 *   - pastille blanche bordée, comme un bouton (cible tactile de 44 px) ;
 *   - à l'arrivée sur l'écran, un halo bleu s'élargit deux fois autour
 *     (animate-halo, app/globals.css), sauf si l'utilisateur a demandé
 *     moins d'animations (motion-safe:) ;
 *   - au survol : bordure bleue et léger grossissement ; à l'appui : la
 *     pastille s'enfonce et se teinte en bleu clair.
 *
 * Masqué sur ordinateur (lg:) : la barre du haut (TopNav) a déjà le logo
 * qui ramène à l'accueil.
 *
 * Logo de moins de 96 px de large : la charte demande alors l'icône
 * d'appli, posée sur une pastille surface-raised (jamais sur le ciel).
 */

import Image from 'next/image';
import Link from 'next/link';

export default function HomeLogoLink() {
  return (
    <Link
      href="/"
      aria-label="Flight Hunter, retour à l’accueil"
      title="Retour à l’accueil"
      className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line
                 bg-surface-raised transition duration-150 ease-out motion-safe:animate-halo
                 hover:scale-105 hover:border-brand-blue
                 active:scale-95 active:border-brand-blue active:bg-brand-blue-soft lg:hidden"
    >
      <Image src="/icons/icon-192.png" alt="" width={42} height={42} className="rounded-full" />
    </Link>
  );
}
