'use server'

/**
 * app/compte/actions.js — Server Actions de « Mon compte »
 *
 * updateAvatar : enregistre l'avatar choisi (profiles.avatar, migration 009),
 * avec la session de l'utilisateur et la RLS (il ne modifie que son profil).
 *
 * deleteAccount : « Supprimer mon compte » (RGPD).
 * Étapes, dans cet ordre :
 *   1. vérifier la session et la confirmation (le pseudo retapé) ;
 *   2. supprimer toutes les photos de l'utilisateur (dossier <user_id>/ du
 *      bucket privé captures) et sa photo de profil (bucket profile-photos),
 *      AVEC SA SESSION : la RLS du Storage ne l'autorise que pour ses fichiers ;
 *   3. supprimer le compte (auth.users). Supabase ne permet cette opération
 *      qu'avec la clé service_role : c'est le seul usage de cette clé pour un
 *      compte utilisateur, et il ne vise que l'appelant (son id vient de la
 *      session, jamais du formulaire). La base supprime alors en cascade son
 *      profil (profiles) et son Hangar (captures) ;
 *   4. effacer les cookies de session et aller à la connexion.
 *
 * Si les photos ne peuvent pas toutes être supprimées, on s'arrête AVANT de
 * supprimer le compte : sinon il resterait des photos que plus personne ne
 * pourrait effacer.
 */

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentUser, getMyProfile } from '@/lib/auth'
import { PHOTO_BUCKET } from '@/lib/captures'
import { PROFILE_PHOTO_BUCKET, profilePhotoPath } from '@/lib/profile-photo-storage'
import { loginUrl } from '@/lib/redirection'
import { getAvatar } from '@/lib/avatars'

// Le Storage renvoie au plus 100 fichiers par lecture de dossier.
const PAGE_SIZE = 100

export async function deleteAccount(_prevState, formData) {
  // Une Server Action est une adresse publique : elle vérifie elle-même la session.
  const user = await getCurrentUser()
  if (!user) redirect(loginUrl('/compte/supprimer'))

  const profile = await getMyProfile(user.id).catch(() => null)
  const typed = String(formData.get('confirmation') ?? '').trim()
  // Pseudo comparé sans tenir compte des majuscules (comme dans la base)
  if (!profile || typed.toLowerCase() !== profile.username.toLowerCase()) {
    return { error: 'Retape ton pseudo exactement pour confirmer.' }
  }

  const admin = createAdminClient()
  if (!admin) {
    console.error('deleteAccount : SUPABASE_SERVICE_ROLE_KEY manquante')
    return { error: 'La suppression est indisponible pour le moment. Réessaie plus tard.' }
  }

  const supabase = await createClient()

  // 2. Photos : on relit le dossier jusqu'à ce qu'il soit vide.
  try {
    await removeAllPhotos(supabase, user.id)
    await removeProfilePhoto(supabase, user.id)
  } catch (error) {
    console.error('deleteAccount : photos non supprimées :', error.message)
    return { error: 'La suppression de tes photos a échoué. Ton compte n’a pas été supprimé : réessaie dans un instant.' }
  }

  // 3. Compte (et, en cascade, profil et Hangar)
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id)
  if (deleteError) {
    console.error('deleteAccount : compte non supprimé :', deleteError.message)
    return { error: 'La suppression du compte a échoué. Tes photos sont déjà effacées ; réessaie dans un instant.' }
  }

  // 4. Le compte n'existe plus : on efface seulement les cookies de ce navigateur.
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/connexion?compte=supprime')
}

/**
 * Supprime la photo de profil (migration 010). Supprimer un fichier absent
 * n'est pas une erreur. Bucket absent (migration pas encore exécutée) :
 * il n'y a pas de photo à effacer.
 */
async function removeProfilePhoto(supabase, userId) {
  const { error } = await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([profilePhotoPath(userId)])
  if (error && !/bucket not found/i.test(error.message)) throw new Error(error.message)
}

/** Supprime tous les fichiers du dossier <userId>/ du bucket des photos. */
async function removeAllPhotos(supabase, userId) {
  const bucket = supabase.storage.from(PHOTO_BUCKET)

  // Garde-fou : jamais plus de 50 tours (5 000 photos).
  for (let round = 0; round < 50; round++) {
    const { data: files, error } = await bucket.list(userId, { limit: PAGE_SIZE })
    if (error) throw new Error(error.message)
    if (!files || files.length === 0) return

    const paths = files.map(file => `${userId}/${file.name}`)
    const { error: removeError } = await bucket.remove(paths)
    if (removeError) throw new Error(removeError.message)
  }
  throw new Error('trop de photos à supprimer')
}

/**
 * Enregistre l'avatar choisi.
 * @param {number} avatarId numéro de 1 à 10 (lib/avatars.js)
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function updateAvatar(avatarId) {
  // Adresse publique : la session est vérifiée ici, jamais l'id du navigateur
  const user = await getCurrentUser()
  if (!user) return { ok: false, error: 'Ta session a expiré. Reconnecte-toi pour choisir ton avatar.' }

  const avatar = getAvatar(avatarId)
  if (!avatar) return { ok: false, error: 'Cet avatar n’existe pas.' }

  const supabase = await createClient()
  const { error } = await supabase.from('profiles').update({ avatar: avatar.id }).eq('id', user.id)
  if (error) {
    console.error('updateAvatar :', error.code, error.message)
    // 42703 : colonne absente, la migration 009 n'est pas encore exécutée
    return { ok: false, error: 'Impossible d’enregistrer ton avatar pour le moment. Réessaie plus tard.' }
  }

  // Partout : rond « Mon compte » de la barre du haut (layout), Mon compte,
  // classement, accueil
  revalidatePath('/', 'layout')
  return { ok: true }
}
