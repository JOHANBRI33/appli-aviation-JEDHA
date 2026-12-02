/**
 * app/photo/page.js — Server Component
 *
 * Écran « Scanner » : l'utilisateur prend un avion en photo et voit le résultat.
 *
 * Ouvert à tous : un visiteur sans compte peut photographier un avion, le
 * faire reconnaître et voir sa fiche. /api/identifier limite le nombre
 * d'analyses (lib/quota.js).
 *
 * Après la reconnaissance :
 *   - compte : « Ajouter à mon Hangar » enregistre la capture depuis le
 *     navigateur (lib/enregistrer-capture.js) ;
 *   - visiteur : « Crée ton compte pour garder cet avion » garde le résultat
 *     (reprise.js) pendant l'inscription ou la connexion, et l'avion est
 *     ajouté au retour (/photo?reprise=1).
 */

import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { chooseUsernameUrl, getCurrentUser, getMyProfile } from '@/lib/auth';
import PhotoClient from './PhotoClient';

export const metadata = {
  title: 'Scanner un avion — Flight Hunter',
};

export default function PhotoPage({ searchParams }) {
  // Lire la session = lire les cookies : seulement dans un <Suspense>
  return (
    <Suspense fallback={null}>
      <PhotoGate searchParams={searchParams} />
    </Suspense>
  );
}

async function PhotoGate({ searchParams }) {
  const user = await getCurrentUser();
  // ?reprise=1 : retour de /inscription ou /connexion avec un résultat gardé
  // (voir app/photo/reprise.js)
  const { reprise } = await searchParams;
  const resume = reprise === '1';

  // Compte sans profil : rien ne pourrait entrer dans le Hangar
  // (captures.user_id → profiles.id). On fait d'abord choisir un pseudo,
  // en gardant la reprise pour après.
  if (user && !(await getMyProfile(user.id))) {
    redirect(chooseUsernameUrl(resume ? '/photo?reprise=1' : '/photo'));
  }

  return <PhotoClient resume={resume} loggedIn={Boolean(user)} />;
}
