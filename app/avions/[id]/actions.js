'use server'

/**
 * app/avions/[id]/actions.js — Server Actions de la galerie d'un avion vu en vrai
 * (fiche ouverte depuis le Hangar, components/CapturePhotos.js)
 *
 *   setCoverPhoto       « Choisir comme couverture »
 *   deleteCapturePhoto  « Supprimer cette photo » (jamais la couverture)
 *
 * Tout passe par la session de l'utilisateur : la RLS de captures,
 * capture_photos et du bucket « captures » ne lui laisse toucher que ses
 * propres lignes et fichiers. La base vérifie aussi (migration 012) : la
 * couverture ne peut désigner qu'une photo de la galerie, et la couverture
 * ne se supprime pas.
 */

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/auth'
import { PHOTO_BUCKET } from '@/lib/captures'

const SERVER_ERROR = 'L’opération a échoué. Réessaie dans un instant.'

/**
 * Photo de la galerie et sa capture, si elles appartiennent à l'utilisateur
 * et correspondent à cet avion.
 */
async function findPhoto(supabase, userId, aircraftId, photoId) {
  if (typeof aircraftId !== 'string' || typeof photoId !== 'string' || !aircraftId || !photoId) return null
  const { data, error } = await supabase
    .from('capture_photos')
    .select('id, photo_path, capture_id, captures!inner(id, aircraft_id, photo_path, status)')
    .eq('id', photoId)
    .eq('user_id', userId)
    .eq('captures.aircraft_id', aircraftId)
    .maybeSingle()
  if (error) {
    console.error('findPhoto :', error.message)
    return null
  }
  return data
}

function refresh(aircraftId) {
  revalidatePath(`/avions/${aircraftId}`)
  revalidatePath('/hangar')
}

/**
 * Fait d'une photo de la galerie la photo de couverture (captures.photo_path).
 * @returns {Promise<{ error?: string }>}
 */
export async function setCoverPhoto(aircraftId, photoId) {
  // Une Server Action est une adresse publique : elle vérifie elle-même la session.
  const user = await getCurrentUser()
  if (!user) return { error: 'Ta session a expiré : reconnecte-toi.' }

  const supabase = await createClient()
  const photo = await findPhoto(supabase, user.id, aircraftId, photoId)
  if (!photo || photo.captures.status !== 'seen') return { error: 'Photo introuvable.' }
  if (photo.captures.photo_path === photo.photo_path) return {}

  const { error } = await supabase
    .from('captures')
    .update({ photo_path: photo.photo_path })
    .eq('id', photo.capture_id)
    .eq('user_id', user.id)
  if (error) {
    console.error('setCoverPhoto :', error.message)
    return { error: SERVER_ERROR }
  }

  refresh(aircraftId)
  return {}
}

/**
 * Supprime une photo de la galerie, puis son fichier. Refusé pour la
 * couverture : il faut d'abord en choisir une autre.
 * @returns {Promise<{ error?: string }>}
 */
export async function deleteCapturePhoto(aircraftId, photoId) {
  const user = await getCurrentUser()
  if (!user) return { error: 'Ta session a expiré : reconnecte-toi.' }

  const supabase = await createClient()
  const photo = await findPhoto(supabase, user.id, aircraftId, photoId)
  if (!photo) return { error: 'Photo introuvable.' }
  if (photo.captures.photo_path === photo.photo_path) {
    return { error: 'C’est ta photo de couverture : choisis d’abord une autre couverture.' }
  }

  // La ligne d'abord : si le fichier ne part pas, il reste invisible (privé)
  const { error } = await supabase
    .from('capture_photos')
    .delete()
    .eq('id', photo.id)
    .eq('user_id', user.id)
  if (error) {
    console.error('deleteCapturePhoto :', error.message)
    return { error: SERVER_ERROR }
  }

  const { error: storageError } = await supabase.storage.from(PHOTO_BUCKET).remove([photo.photo_path])
  if (storageError) console.error(`deleteCapturePhoto : photo ${photo.photo_path} non supprimée :`, storageError.message)

  refresh(aircraftId)
  return {}
}
