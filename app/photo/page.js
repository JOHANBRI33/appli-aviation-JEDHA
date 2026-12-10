/**
 * app/photo/page.js — Server Component
 *
 * Écran « Scanner » : l'utilisateur prend un avion en photo et voit le résultat.
 *
 * Connexion obligatoire (décision d'équipe du 10/12/2026) : un visiteur est
 * renvoyé vers /connexion, puis revient ici. /api/identifier refuse aussi
 * une analyse sans compte et limite le nombre d'analyses (lib/quota.js).
 * Le parcours « visiteur » ci-dessous (reprise.js) ne sert plus qu'au retour
 * après une session expirée.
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
import { cacheLife } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { chooseUsernameUrl, getMyProfile, requireUser } from '@/lib/auth';
import PhotoClient from './PhotoClient';

/**
 * Catalogue léger pour « Ce n'est pas ça » : chercher son avion dans le
 * catalogue sans quitter l'écran (et sans perdre la photo). Lecture
 * publique (RLS : avions visibles), mise en cache une heure comme /recherche.
 * Environ 330 lignes : le filtrage se fait dans le navigateur.
 */
async function getCatalogue() {
  'use cache';
  cacheLife('hours');

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const { data, error } = await supabase
    .from('aircraft')
    .select('id, name, manufacturer, category, rarity')
    .order('name');

  if (error) throw new Error(`Lecture du catalogue impossible : ${error.message}`);
  return data;
}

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
  // ?reprise=1 : retour de /inscription ou /connexion avec un résultat gardé
  // (voir app/photo/reprise.js)
  const { reprise } = await searchParams;
  const resume = reprise === '1';

  // Connexion obligatoire pour photographier (en plus du proxy)
  const user = await requireUser(resume ? '/photo?reprise=1' : '/photo');

  // Compte sans profil : rien ne pourrait entrer dans le Hangar
  // (captures.user_id → profiles.id). On fait d'abord choisir un pseudo,
  // en gardant la reprise pour après.
  if (user && !(await getMyProfile(user.id))) {
    redirect(chooseUsernameUrl(resume ? '/photo?reprise=1' : '/photo'));
  }

  // Catalogue indisponible : l'écran marche quand même, sans la recherche
  let catalogue = [];
  try {
    catalogue = await getCatalogue();
  } catch (error) {
    console.warn('/photo :', error.message);
  }

  return <PhotoClient resume={resume} loggedIn={Boolean(user)} catalogue={catalogue} />;
}
