'use client'

/**
 * app/mot-de-passe-oublie/MotDePasseOublieForm.js — Client Component
 *
 * Formulaire « Mot de passe oublié ». L'envoi passe par la Server Action
 * requestPasswordReset (app/auth/actions.js). Une fois le lien envoyé, le
 * formulaire laisse la place au message « Vérifie ta boîte mail ».
 */

import { useActionState } from 'react'
import Link from 'next/link'
import { requestPasswordReset } from '@/app/auth/actions'
import { TextField, FormError, SubmitButton } from '@/components/AuthForm'
import { MailIcon } from '@/components/icons'

export default function MotDePasseOublieForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, null)

  if (state?.sent) return <CheckYourEmail email={state.values.email} />

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state?.values?.email}
      />

      <FormError message={state?.error} />

      <div className="flex flex-col gap-3 pt-2">
        <SubmitButton pending={pending} pendingLabel="Envoi…">Recevoir le lien</SubmitButton>
        <Link href="/connexion" className="inline-flex min-h-11 items-center justify-center text-sm font-semibold text-brand-blue">
          Je m’en souviens, me connecter
        </Link>
      </div>
    </form>
  )
}

/** Message affiché après l'envoi (même présentation qu'à l'inscription). */
function CheckYourEmail({ email }) {
  return (
    <div role="status" className="flex flex-col items-start gap-3 rounded-lg border border-line bg-surface-raised p-4">
      <span className="flex h-11 w-11 items-center justify-center rounded-sm bg-success-soft text-success">
        <MailIcon className="h-5.5 w-5.5" />
      </span>
      <h2 className="typo-title-md text-ink">Vérifie ta boîte mail</h2>
      <p className="typo-body text-ink-muted">
        Si un compte existe avec <span className="font-semibold text-ink">{email}</span>, un lien vient de partir.
        Ouvre-le <span className="font-semibold text-ink">dans ce navigateur</span>, dans l’heure, pour choisir un nouveau mot de passe.
      </p>
      <p className="typo-body-sm text-ink-muted">Rien reçu ? Regarde dans les courriers indésirables.</p>
    </div>
  )
}
