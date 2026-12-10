/**
 * app/nouveau-mot-de-passe/page.js — Server Component
 *
 * Écran « Nouveau mot de passe », ouvert par le lien « Mot de passe oublié »
 * (app/auth/confirm a déjà ouvert la session). Sans session, le lien a
 * expiré : retour à la connexion avec un message.
 *
 * La session se lit dans un <Suspense> (cacheComponents, voir lib/auth.js).
 */

import { Suspense } from 'react'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import SkyBackground from '@/components/SkyBackground'
import { getCurrentUser } from '@/lib/auth'
import NouveauMotDePasseForm from './NouveauMotDePasseForm'

export const metadata = { title: 'Nouveau mot de passe — Flight Hunter' }

export default function NouveauMotDePassePage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-8 pb-8">
      <SkyBackground />

      <header className="flex flex-col gap-0.5 pb-6">
        <h1 className="typo-title-lg text-ink">Nouveau mot de passe</h1>
        <p className="text-sm text-ink-muted">Choisis-le, puis tu arriveras sur ton accueil.</p>
      </header>

      <Suspense fallback={null}>
        <NouveauMotDePasseContent />
      </Suspense>
    </main>
  )
}

async function NouveauMotDePasseContent() {
  // Calculé à chaque visite (lecture de la session et des cookies)
  await connection()

  const user = await getCurrentUser()
  if (!user) redirect('/connexion?erreur=lien-mot-de-passe')
  return <NouveauMotDePasseForm email={user.email} />
}
