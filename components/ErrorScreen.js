'use client';

/**
 * components/ErrorScreen.js
 *
 * Écran d'erreur en français, à la charte Flight Hunter, partagé par
 * app/error.js (toute l'appli) et app/ciel/error.js (la carte). Remplace
 * l'écran anglais de Next.js (« This page couldn't load »).
 *
 * Une seule action principale : « Réessayer » (bleu), puis un lien vers
 * l'accueil. Le détail technique de l'erreur n'est jamais affiché à
 * l'utilisateur : il part dans la console du navigateur pour l'équipe.
 *
 * Props :
 *   error  {unknown}   ce qui a été levé (pas forcément une Error)
 *   retry  {function}  fournie par Next : recharge et réaffiche la page
 *   title  {string}    titre de l'écran
 *   text   {string}    explication sous le titre
 */

import { useEffect } from 'react';
import Link from 'next/link';
import SkyBackground from '@/components/SkyBackground';
import { CircleAlertIcon } from '@/components/icons';

export default function ErrorScreen({ error, retry, title, text }) {
  useEffect(() => {
    console.error('[Flight Hunter] erreur affichée à l’utilisateur :', error);
  }, [error]);

  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8">
      <SkyBackground />

      <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 py-12 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-raised text-danger">
          <CircleAlertIcon className="h-7 w-7" />
        </span>
        <h1 className="typo-title-lg text-ink">{title}</h1>
        <p className="typo-body text-ink-muted">{text}</p>
      </div>

      <div className="flex flex-col items-center gap-3.5">
        <button
          type="button"
          onClick={() => retry()}
          className="typo-label flex h-13.5 w-full items-center justify-center rounded-md bg-brand-blue
                     px-5 text-on-brand active:bg-brand-blue-strong btn-3d btn-shine"
        >
          Réessayer
        </button>
        <Link href="/" className="flex min-h-11 items-center justify-center text-sm font-semibold text-brand-blue">
          Retour à l’accueil
        </Link>
      </div>
    </main>
  );
}
