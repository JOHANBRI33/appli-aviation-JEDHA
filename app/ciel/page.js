/**
 * app/ciel/page.js — « Le ciel autour de moi » : les avions en vol à environ 50 km
 *
 * Réservé aux utilisateurs connectés (la route /api/ciel l'exige aussi :
 * quota d'adsb.lol). Tout le reste se passe dans le navigateur
 * (CielClient.js) : position, carte, rafraîchissement. Les musées d'aviation
 * (lib/musees.js) sont lus ici et montrés sur la même carte.
 */

import { Suspense } from 'react';
import { connection } from 'next/server';
import SkyBackground from '@/components/SkyBackground';
import BackButton from '@/components/BackButton';
import { requireUser } from '@/lib/auth';
import { getMuseums } from '@/lib/musees';
import CielClient from './CielClient';

export const metadata = {
  title: 'Le ciel autour de moi — Flight Hunter',
};

export default function CielPage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:max-w-5xl lg:pt-8">
      <SkyBackground />

      <BackButton />

      <header className="flex flex-col gap-0.5 pb-4.5">
        <h1 className="typo-title-lg text-ink">Le ciel autour de moi</h1>
        <p className="typo-body-sm text-ink-muted">Les avions en vol dans un rayon d’environ 50 km</p>
      </header>

      <Suspense fallback={<p className="typo-body text-ink-muted">Chargement…</p>}>
        <CielGate />
      </Suspense>
    </main>
  );
}

async function CielGate() {
  // Lecture de la session (cookies) : calculée à chaque visite
  await connection();
  await requireUser('/ciel');
  // Musées d'aviation : épingles en plus des avions (bouton « Musées »)
  const museums = await getMuseums();
  return <CielClient museums={museums} />;
}
