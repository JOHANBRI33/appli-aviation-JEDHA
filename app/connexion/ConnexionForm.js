'use client'

/**
 * app/connexion/ConnexionForm.js — Client Component
 *
 * Formulaire de connexion. L'envoi passe par la Server Action signIn
 * (app/auth/actions.js) ; useActionState garde sa réponse (erreur, valeurs
 * saisies) et indique quand l'envoi est en cours.
 *
 * Email mémorisé : à chaque envoi, l'email est gardé dans ce navigateur
 * (localStorage, jamais le mot de passe) et pré-rempli à la visite suivante.
 * autoComplete="username" aide aussi le gestionnaire de mots de passe du
 * téléphone à proposer d'enregistrer le compte.
 */

import { useActionState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { signIn, signInWithGoogle } from '@/app/auth/actions'
import { TextField, FormError, SubmitButton } from '@/components/AuthForm'
import PasswordField from '@/components/PasswordField'
import { safeNextPath } from '@/lib/redirection'

// Clé du dernier email utilisé dans ce navigateur
const EMAIL_STORAGE_KEY = 'flight-hunter-email'

// Messages affichés quand on arrive ici avec ?erreur=…
const URL_ERRORS = {
  lien: 'Ce lien de confirmation a expiré ou a déjà servi. Connecte-toi, ou inscris-toi à nouveau.',
  'lien-mot-de-passe': 'Ce lien a expiré, a déjà servi ou a été ouvert dans un autre navigateur. Demande un nouveau lien avec « Mot de passe oublié ».',
  google: 'La connexion avec Google n’a pas abouti. Pour un premier compte, crée d’abord un compte avec un pseudo.',
}

export default function ConnexionForm() {
  const searchParams = useSearchParams()
  const next = safeNextPath(searchParams.get('suivant'))
  const [state, formAction, pending] = useActionState(signIn, null)
  const [googleState, googleAction, googlePending] = useActionState(signInWithGoogle, null)
  const emailRef = useRef(null)

  // Pré-remplit le dernier email utilisé (si le champ est encore vide)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(EMAIL_STORAGE_KEY)
      if (saved && emailRef.current && !emailRef.current.value) emailRef.current.value = saved
    } catch {
      // Stockage indisponible (navigation privée…) : on ne pré-remplit pas
    }
  }, [])

  // Garde l'email au moment de l'envoi, puis envoie le formulaire
  function handleSubmit(formData) {
    try {
      localStorage.setItem(EMAIL_STORAGE_KEY, String(formData.get('email') ?? '').trim())
    } catch {
      // Stockage indisponible : la connexion marche quand même
    }
    return formAction(formData)
  }

  const urlError = searchParams.get('erreur')
  const error = state?.error ?? (urlError === 'google' ? null : URL_ERRORS[urlError])
  const googleError = googleState?.error ?? (urlError === 'google' ? URL_ERRORS.google : null)
  // Retour ici après « Supprimer mon compte » (app/compte/actions.js)
  const accountDeleted = searchParams.get('compte') === 'supprime' && !state

  return (
    <div className="flex flex-col gap-4">
      {accountDeleted && (
        <p role="status" className="typo-body-sm rounded-sm bg-success-soft p-3 text-success">
          Ton compte et toutes tes données ont bien été supprimés.
        </p>
      )}

      {/* Page où revenir après la connexion */}
      <form action={handleSubmit} className="flex flex-col gap-4">
        <input type="hidden" name="suivant" value={next} />

        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          required
          defaultValue={state?.values?.email}
          ref={emailRef}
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
        </div>
      </form>

      <div className="flex items-center gap-3 text-sm text-ink-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span>ou</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form action={googleAction} className="flex flex-col gap-3">
        <input type="hidden" name="suivant" value={next} />
        <FormError message={googleError} />
        <button
          type="submit"
          disabled={googlePending}
          className="typo-label flex h-13.5 w-full items-center justify-center rounded-md border-[1.5px]
                     border-line bg-surface-raised px-5 text-ink disabled:opacity-60"
        >
          {googlePending ? 'Redirection vers Google…' : 'Continuer avec Google'}
        </button>
        <p className="typo-body-sm text-center text-ink-muted">
          Pour un premier compte, inscris-toi d&apos;abord avec un pseudo.
        </p>
      </form>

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
  )
}
