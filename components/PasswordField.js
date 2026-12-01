'use client'

/**
 * components/PasswordField.js
 *
 * Champ « mot de passe » avec un œil à droite : le toucher affiche le mot de
 * passe en clair (pour vérifier une faute de frappe), le toucher encore le
 * masque. Même apparence que TextField (components/AuthForm.js).
 *
 * Utilisé sur /connexion, /inscription et /nouveau-mot-de-passe.
 * Les autres props (autoComplete, required, minLength…) vont à l'<input>.
 */

import { useState } from 'react'
import { EyeIcon, EyeOffIcon } from '@/components/icons'
import { INPUT_CLASS } from '@/components/AuthForm'

export default function PasswordField({ label, name, hint, ...inputProps }) {
  const [visible, setVisible] = useState(false)
  const hintId = hint ? `${name}-aide` : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-[13px] font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={visible ? 'text' : 'password'}
          aria-describedby={hintId}
          // Place à droite pour l'œil, pour que le texte ne passe pas dessous.
          className={`${INPUT_CLASS} w-full pr-13`}
          {...inputProps}
        />
        {/* type="button" : le toucher ne doit pas envoyer le formulaire. */}
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          aria-controls={name}
          className="absolute inset-y-0 right-1 my-auto flex h-11 w-11 items-center justify-center
                     rounded-md text-ink-muted hover:text-ink active:bg-brand-blue-soft"
        >
          {visible ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
        </button>
      </div>
      {hint && <p id={hintId} className="typo-body-sm text-ink-muted">{hint}</p>}
    </div>
  )
}
