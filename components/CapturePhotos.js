'use client'

/**
 * components/CapturePhotos.js — galerie d'un avion vu en vrai (fiche ouverte
 * depuis le Hangar)
 *
 * Jusqu'à 3 photos privées (la base en accepte 5) (adresses signées valables 1 h, fournies par la
 * page). Pour chacune : « Choisir comme couverture », « Supprimer cette photo ».
 * La couverture ne se supprime pas : bouton désactivé, avec l'explication.
 * Server Actions : app/avions/[id]/actions.js.
 *
 * Props :
 *   aircraftId {string}
 *   name       {string}  nom de l'avion (texte alternatif des photos)
 *   photos     {Array<{ id: string, url: string | null, isCover: boolean }>}
 */

import { useState, useTransition } from 'react'
import { deleteCapturePhoto, setCoverPhoto } from '@/app/avions/[id]/actions'
import { PlaneIcon } from '@/components/icons'

export default function CapturePhotos({ aircraftId, name, photos }) {
  const [error, setError] = useState(null)
  const [confirmId, setConfirmId] = useState(null) // photo dont on confirme la suppression
  const [pending, startTransition] = useTransition()

  function run(action, photoId) {
    setError(null)
    startTransition(async () => {
      const result = await action(aircraftId, photoId)
      if (result?.error) setError(result.error)
      setConfirmId(null)
    })
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <ul className="grid grid-cols-2 gap-3">
        {photos.map((photo, index) => (
          <li key={photo.id} className="flex flex-col gap-1">
            <div className="relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-sm bg-linear-to-b from-brand-blue to-brand-blue-soft text-on-brand">
              {photo.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- adresse signée Supabase, temporaire : next/image ne doit pas la mettre en cache
                <img src={photo.url} alt={`Ta photo ${index + 1} du ${name}`} className="h-full w-full object-cover" />
              ) : (
                <PlaneIcon className="h-8 w-8" strokeWidth={1.5} />
              )}
              {photo.isCover && (
                <span className="typo-data absolute top-1.5 left-1.5 rounded-full bg-brand-navy px-2 py-0.5 text-on-brand">
                  Couverture
                </span>
              )}
            </div>

            {!photo.isCover && (
              <button
                type="button"
                onClick={() => run(setCoverPhoto, photo.id)}
                disabled={pending}
                className="typo-body-sm flex min-h-11 items-center text-left font-semibold text-brand-blue disabled:opacity-60"
              >
                Choisir comme couverture
              </button>
            )}

            {photo.isCover ? (
              <>
                <button
                  type="button"
                  disabled
                  aria-describedby={`couverture-${photo.id}`}
                  className="typo-body-sm flex min-h-11 items-center text-left text-ink-muted opacity-60"
                >
                  Supprimer cette photo
                </button>
                <p id={`couverture-${photo.id}`} className="typo-credit text-ink-muted">
                  {photos.length > 1
                    ? 'C’est ta couverture : choisis d’abord une autre couverture.'
                    : 'Ta seule photo : elle part si tu retires l’avion de ton Hangar.'}
                </p>
              </>
            ) : confirmId === photo.id ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmId(null)}
                  disabled={pending}
                  className="typo-body-sm min-h-11 flex-1 rounded-md border border-line bg-surface-raised text-ink btn-gloss-light"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => run(deleteCapturePhoto, photo.id)}
                  disabled={pending}
                  className="typo-body-sm min-h-11 flex-1 rounded-md border-[1.5px] border-danger font-semibold text-danger disabled:opacity-60 btn-3d-danger"
                >
                  Supprimer
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmId(photo.id)}
                disabled={pending}
                className="typo-body-sm flex min-h-11 items-center text-left font-semibold text-danger disabled:opacity-60"
              >
                Supprimer cette photo
              </button>
            )}
          </li>
        ))}
      </ul>

      {error && <p role="alert" className="typo-body-sm text-danger">{error}</p>}
    </div>
  )
}
