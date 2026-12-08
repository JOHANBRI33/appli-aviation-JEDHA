'use client'

/**
 * app/compte/supprimer/SupprimerCompteForm.js — Client Component
 *
 * Confirmation de la suppression : l'utilisateur retape son pseudo. Le
 * bouton reste désactivé tant que le pseudo n'est pas le bon (la Server
 * Action deleteAccount le vérifie aussi de son côté).
 *
 * Props :
 *   username {string}  pseudo de l'utilisateur connecté
 */

import { useActionState, useState } from 'react'
import { deleteAccount } from '@/app/compte/actions'
import { FormError, TextField } from '@/components/AuthForm'
import { TrashIcon } from '@/components/icons'

export default function SupprimerCompteForm({ username }) {
  const [state, formAction, pending] = useActionState(deleteAccount, null)
  const [typed, setTyped] = useState('')
  const matches = typed.trim().toLowerCase() === username.toLowerCase()

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <TextField
        label={`Pour confirmer, tape ton pseudo : ${username}`}
        name="confirmation"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={typed}
        onChange={event => setTyped(event.target.value)}
      />

      <FormError message={state?.error} />

      {/* Action destructrice : rouge, jamais le bleu de l'action principale */}
      <button
        type="submit"
        disabled={!matches || pending}
        className="typo-label flex h-13.5 w-full items-center justify-center gap-2 rounded-md bg-danger
                   px-5 text-on-brand disabled:opacity-40 btn-3d-danger"
      >
        <TrashIcon className="h-5 w-5" />
        {pending ? 'Suppression…' : 'Supprimer définitivement mon compte'}
      </button>
    </form>
  )
}
