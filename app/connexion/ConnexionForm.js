'use client'

/**
 * app/connexion/ConnexionForm.js — Client Component
 *
 * Formulaire de connexion. L'envoi passe par la Server Action signIn
 * (app/auth/actions.js) ; useActionState garde sa réponse (erreur, valeurs
 * saisies) et indique quand l'envoi est en cours.
 */

import { useActionState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { signIn } from '@/app/auth/actions'
import { TextField, FormError, SubmitButton } from '@/components/AuthForm'
import PasswordField from '@/components/PasswordField'
import { safeNextPath } from '@/lib/redirection'

// Messages affichés quand on arrive ici avec ?erreur=…
const URL_ERRORS = {
  lien: 'Ce lien de confirmation a expiré ou a déjà servi. Connecte-toi, ou inscris-toi à nouveau.',
  'lien-mot-de-passe': 'Ce lien a expiré, a déjà servi ou a été ouvert dans un autre navigateur. Demande un nouveau lien avec « Mot de passe oublié ».',
}

export default function ConnexionForm() {
  const searchParams = useSearchParams()
  const next = safeNextPath(searchParams.get('suivant'))
  const [state, formAction, pending] = useActionState(signIn, null)

  const error = state?.error ?? URL_ERRORS[searchParams.get('erreur')]
  // Retour ici après « Supprimer mon compte » (app/compte/actions.js)
  const accountDeleted = searchParams.get('compte') === 'supprime' && !state

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {accountDeleted && (
        <p role="status" className="typo-body-sm rounded-sm bg-success-soft p-3 text-success">
          Ton compte et toutes tes données ont bien été supprimés.
        </p>
      )}

      {/* Page où revenir après la connexion */}
      <input type="hidden" name="suivant" value={next} />

      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state?.values?.email}
      />
      <PasswordField
        label="Mot de passe"
        name="password"
        autoComplete="current-password"
        required
      />
      <Link
        href="/mot-de-passe-oublie"
        className="-mt-2 inline-flex min-h-11 items-center self-end text-sm font-semibold text-brand-blue"
      >
        Mot de passe oublié ?
      </Link>

      <FormError message={error} />

      <div className="flex flex-col gap-3 pt-2">
        <SubmitButton pending={pending} pendingLabel="Connexion…">Se connecter</SubmitButton>
        <p className="typo-body-sm text-center text-ink-muted">
          Pas encore de compte ?{' '}
          <Link
            href={`/inscription?suivant=${encodeURIComponent(next)}`}
            className="inline-flex min-h-11 items-center font-semibold text-brand-blue"
          >
            Créer un compte
          </Link>
        </p>
      </div>
    </form>
  )
}
