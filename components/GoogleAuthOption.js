'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function GoogleAuthOption({ next, mode = 'signin' }) {
  const searchParams = useSearchParams()
  const buttonRef = useRef(null)
  const [error, setError] = useState(null)
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
    if (!clientId || !buttonRef.current) return

    async function handleCredential(response) {
      setError(null)
      const supabase = createClient()
      const { error: signInError } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: response.credential,
      })

      if (signInError) {
        setError('La connexion avec Google n’a pas abouti. Réessaie dans un instant.')
        return
      }

      window.location.assign(next)
    }

    function initializeGoogle() {
      if (!window.google?.accounts?.id) return
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleCredential,
        context: 'signin',
      })
      window.google.accounts.id.renderButton(buttonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: 320,
        locale: 'fr',
      })
      setInitialized(true)
    }

    const existingScript = document.querySelector('script[data-google-identity]')
    if (existingScript) {
      if (window.google?.accounts?.id) initializeGoogle()
      else existingScript.addEventListener('load', initializeGoogle)
      return () => existingScript.removeEventListener('load', initializeGoogle)
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.dataset.googleIdentity = 'true'
    script.addEventListener('load', initializeGoogle)
    document.head.appendChild(script)

    return () => script.removeEventListener('load', initializeGoogle)
  }, [next])

  const urlError = searchParams.get('erreur') === 'google'
    ? 'La connexion avec Google n’a pas abouti. Réessaie dans un instant.'
    : null

  return (
    <>
      <div className="flex flex-col gap-3">
        {error || urlError ? (
          <p role="alert" className="typo-body-sm rounded-sm bg-error-soft p-3 text-error">
            {error || urlError}
          </p>
        ) : null}
        <div ref={buttonRef} className="flex min-h-11 justify-center" />
        {!initialized && !process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? (
          <p className="typo-body-sm text-center text-ink-muted">
            Connexion Google non configurée.
          </p>
        ) : null}
        <p className="typo-body-sm text-center text-ink-muted">
          {mode === 'signup'
            ? 'Avec email et mot de passe, choisis ton pseudo dans le formulaire ci-dessus. Avec Google, tu le choisiras après la connexion.'
            : 'Première connexion avec Google ? Tu choisiras ton pseudo après la connexion.'}{' '}
          En utilisant ton compte, tu acceptes les{' '}
          <Link href="/cgu" className="font-semibold text-brand-blue">conditions d’utilisation</Link>
          {' '}et la{' '}
          <Link href="/confidentialite" className="font-semibold text-brand-blue">politique de confidentialité</Link>.
        </p>
      </div>
    </>
  )
}
