'use client'

/**
 * app/nouveau-mot-de-passe/NouveauMotDePasseForm.js — Client Component
 *
 * Nouveau mot de passe, saisi deux fois. L'envoi passe par la Server Action
 * updatePassword (app/auth/actions.js), qui ramène ensuite à l'accueil.
 *
 * Props :
 *   email {string|null}  adresse du compte, rappelée au-dessus du formulaire
 */

import { useActionState } from 'react'
import { updatePassword } from '@/app/auth/actions'
import { FormError, SubmitButton } from '@/components/AuthForm'
import PasswordField from '@/components/PasswordField'

export default function NouveauMotDePasseForm({ email }) {
  const [state, formAction, pending] = useActionState(updatePassword, null)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {email && (
        <p className="typo-body-sm text-ink-muted">
          Compte : <span className="font-semibold text-ink">{email}</span>
        </p>
      )}

      <PasswordField
        label="Nouveau mot de passe"
        name="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="8 caractères minimum."
      />
      <PasswordField
        label="Confirme le mot de passe"
        name="confirmation"
        autoComplete="new-password"
        required
        minLength={8}
      />

      <FormError message={state?.error} />

      <div className="pt-2">
        <SubmitButton pending={pending} pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
      </div>
    </form>
  )
}
