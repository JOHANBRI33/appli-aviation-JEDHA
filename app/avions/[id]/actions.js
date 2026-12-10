'use server'

/**
 * app/avions/[id]/actions.js — Server Actions de la galerie d'un avion vu en vrai
 * (fiche ouverte depuis le Hangar, components/CapturePhotos.js)
 *
 *   setCoverPhoto       « Choisir comme couverture »
 *   deleteCapturePhoto  « Supprimer cette photo » (jamais la couverture)
 *
 * Tout passe par la session de l'utilisateur : la RLS de la table photos
 * (migration 016) et du bucket « captures » ne lui laisse toucher que ses
 * propres lignes et fichiers. La couverture est la photo cochée is_cover ;
 * si aucune ne l'est, la vue hangar prend la plus ancienne (cover_path).
 */

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/auth'
import { PHOTO_BUCKET } from '@/lib/captures'

const SERVER_ERROR = 'L’opération a échoué. Réessaie dans un instant.'

/**
 * Photo de l'utilisateur, si elle existe et correspond à cet avion, avec
 * la couverture actuelle de l'avion (cover_path de la vue hangar).
 * @returns {Promise<{ id: string, storage_path: string, coverPath: string } | null>}
 */
async function findPhoto(supabase, userId, aircraftId, photoId) {
  if (typeof aircraftId !== 'string' || typeof photoId !== 'string' || !aircraftId || !photoId) return null

  const [photo, hangar] = await Promise.all([
    supabase
      .from('photos')
      .select('id, storage_path')
      .eq('id', photoId)
      .eq('user_id', userId)
      .eq('aircraft_id', aircraftId)
      .maybeSingle(),
    supabase
      .from('hangar')
      .select('cover_path')
      .eq('aircraft_id', aircraftId)
      .maybeSingle(),
  ])

  const error = photo.error ?? hangar.error
  if (error) {
    console.error('findPhoto :', error.message)
    return null
  }
  if (!photo.data || !hangar.data) return null
  return { ...photo.data, coverPath: hangar.data.cover_path }
}

function refresh(aircraftId) {
  revalidatePath(`/avions/${aircraftId}`)
  revalidatePath('/hangar')
}

/**
 * Fait d'une photo la photo de couverture de son avion.
 * Deux étapes, dans cet ordre à cause de la règle « une seule couverture par
 * avion » (index photos_one_cover_idx) : on décoche l'ancienne, puis on
 * coche la nouvelle. Si la 2e étape échoue, l'avion n'a plus de photo
 * cochée : la vue hangar montre alors la plus ancienne, rien ne casse.
 * @returns {Promise<{ error?: string }>}
 */
export async function setCoverPhoto(aircraftId, photoId) {
  // Une Server Action est une adresse publique : elle vérifie elle-même la session.
  const user = await getCurrentUser()
  if (!user) return { error: 'Ta session a expiré : reconnecte-toi.' }

  const supabase = await createClient()
  const photo = await findPhoto(supabase, user.id, aircraftId, photoId)
  if (!photo) return { error: 'Photo introuvable.' }
  if (photo.coverPath === photo.storage_path) return {}

  // 1. Décocher l'ancienne couverture (s'il y en a une)
  const uncheck = await supabase
    .from('photos')
    .update({ is_cover: false })
    .eq('user_id', user.id)
    .eq('aircraft_id', aircraftId)
    .eq('is_cover', true)
  if (uncheck.error) {
    console.error('setCoverPhoto (décocher) :', uncheck.error.message)
    return { error: SERVER_ERROR }
  }

  // 2. Cocher la nouvelle
  const check = await supabase
    .from('photos')
    .update({ is_cover: true })
    .eq('id', photo.id)
    .eq('user_id', user.id)
  if (check.error) {
    console.error('setCoverPhoto (cocher) :', check.error.message)
    return { error: SERVER_ERROR }
  }

  refresh(aircraftId)
  return {}
}

/**
 * Supprime une photo de la galerie, puis son fichier. Refusé pour la
 * couverture : il faut d'abord en choisir une autre (et la dernière photo
 * part avec « Retirer de mon Hangar »).
 * @returns {Promise<{ error?: string }>}
 */
export async function deleteCapturePhoto(aircraftId, photoId) {
  const user = await getCurrentUser()
  if (!user) return { error: 'Ta session a expiré : reconnecte-toi.' }

  const supabase = await createClient()
  const photo = await findPhoto(supabase, user.id, aircraftId, photoId)
  if (!photo) return { error: 'Photo introuvable.' }
  if (photo.coverPath === photo.storage_path) {
    return { error: 'C’est ta photo de couverture : choisis d’abord une autre couverture.' }
  }

  // La ligne d'abord : si le fichier ne part pas, il reste invisible (privé)
  const { error } = await supabase
    .from('photos')
    .delete()
    .eq('id', photo.id)
    .eq('user_id', user.id)
  if (error) {
    console.error('deleteCapturePhoto :', error.message)
    return { error: SERVER_ERROR }
  }

  const { error: storageError } = await supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path])
  if (storageError) console.error(`deleteCapturePhoto : photo ${photo.storage_path} non supprimée :`, storageError.message)

  refresh(aircraftId)
  return {}
}
