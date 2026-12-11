/**
 * app/compte/supprimer/page.js — Server Component
 *
 * Écran « Supprimer mon compte », ouvert depuis Mon compte. Explique ce qui
 * sera effacé, puis demande de retaper son pseudo avant de supprimer
 * (Server Action deleteAccount, app/compte/actions.js).
 *
 * Connexion obligatoire (requireProfile, en plus du proxy). La session se lit
 * dans un <Suspense> (cacheComponents, voir lib/auth.js).
 */

import { Suspense } from 'react';
import { connection } from 'next/server';
import SkyBackground from '@/components/SkyBackground';
import BackButton from '@/components/BackButton';
import { requireProfile } from '@/lib/auth';
import SupprimerCompteForm from './SupprimerCompteForm';

export const metadata = { title: 'Supprimer mon compte — Flight Hunter' };

export default function SupprimerComptePage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:pt-8">
      <SkyBackground />

      <BackButton fallbackHref="/compte" />

      <header className="pb-5">
        <h1 className="typo-title-lg text-ink">Supprimer mon compte</h1>
      </header>

      <Suspense fallback={<p className="typo-body text-ink-muted">Chargement…</p>}>
        <SupprimerContent />
      </Suspense>
    </main>
  );
}

async function SupprimerContent() {
  // Calculé à chaque visite (lecture de la session et des cookies)
  await connection();

  const { profile } = await requireProfile('/compte/supprimer');

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2 rounded-lg border border-line bg-surface-raised p-4">
        <p className="typo-body font-semibold text-ink">Ce qui sera effacé, définitivement :</p>
        <ul className="typo-body flex list-disc flex-col gap-1 pl-5 text-ink-muted">
          <li>ton compte, ton email et ton pseudo ;</li>
          <li>ton Hangar : tous les avions vus en vrai et ta collection ;</li>
          <li>toutes tes photos ;</li>
          <li>tes points, tes badges et ta place au classement.</li>
        </ul>
        <p className="typo-body-sm text-ink-muted">Il n’y a pas de retour en arrière possible.</p>
      </section>

      <SupprimerCompteForm username={profile.username} />
    </div>
  );
}
