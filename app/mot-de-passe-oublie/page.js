/**
 * app/mot-de-passe-oublie/page.js — Server Component
 *
 * Écran « Mot de passe oublié » : l'utilisateur donne son email, Supabase lui
 * envoie un lien. Le lien ouvre sa session (app/auth/confirm), puis l'écran
 * /nouveau-mot-de-passe.
 */

import SkyBackground from '@/components/SkyBackground'
import BackButton from '@/components/BackButton'
import MotDePasseOublieForm from './MotDePasseOublieForm'

export const metadata = { title: 'Mot de passe oublié — Flight Hunter' }

export default function MotDePasseOubliePage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8">
      <SkyBackground />

      <BackButton fallbackHref="/connexion" />

      <header className="flex flex-col gap-0.5 pb-6">
        <h1 className="typo-title-lg text-ink">Mot de passe oublié</h1>
        <p className="text-sm text-ink-muted">Donne l’email de ton compte : on t’envoie un lien pour en choisir un nouveau.</p>
      </header>

      <MotDePasseOublieForm />
    </main>
  )
}
