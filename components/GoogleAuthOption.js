'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { signInWithGoogle } from '@/app/auth/actions'
import { FormError } from '@/components/AuthForm'

export default function GoogleAuthOption({ next }) {
  const searchParams = useSearchParams()
  const [state, formAction, pending] = useActionState(signInWithGoogle, null)
  const error = state?.error ?? (searchParams.get('erreur') === 'google'
    ? 'La connexion avec Google n’a pas abouti. Réessaie dans un instant.'
    : null)

  return (
    <>
      <div className="flex items-center gap-3 text-sm text-ink-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span>ou</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="suivant" value={next} />
        <FormError message={error} />
        <button
          type="submit"
          disabled={pending}
          className="typo-label flex h-13.5 w-full items-center justify-center rounded-md border-[1.5px]
                     border-line bg-surface-raised px-5 text-ink disabled:opacity-60"
        >
          {pending ? 'Redirection vers Google…' : 'Continuer avec Google'}
        </button>
        <p className="typo-body-sm text-center text-ink-muted">
          Première connexion ? Choisis ton pseudo après Google. En créant un compte, tu acceptes les{' '}
          <Link href="/cgu" className="font-semibold text-brand-blue">conditions d’utilisation</Link>
          {' '}et la{' '}
          <Link href="/confidentialite" className="font-semibold text-brand-blue">politique de confidentialité</Link>.
        </p>
      </form>
    </>
  )
}
