'use server'

/**
 * app/hangar/actions.js — Server Action du Hangar : « Retirer de mon Hangar »
 *
 * Supprime les photos d'un avion (lignes de la table photos, migration 016)
 * PUIS leurs fichiers, avec la session de l'utilisateur : la RLS n'autorise
 * que ses propres lignes et fichiers.
 *
 * Pourquoi les lignes d'abord : si un fichier ne peut pas être supprimé, il
 * reste un fichier invisible (que seul son auteur pourrait lire) ; dans
 * l'ordre inverse, il resterait un avion dans le Hangar dont la photo
 * ne s'affiche plus.
 *
 * (« Ajouter à ma collection » a disparu avec la collection, migration 016.)
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/auth'
import { PHOTO_BUCKET } from '@/lib/captures'
import { loginUrl } from '@/lib/redirection'

/**
 * @param {string} aircraftId avion à retirer (lié par .bind dans RemoveCaptureButton)
 * @returns {Promise<{ error: string } | never>} redirige vers /hangar en cas de succès
 */
export async function removeCapture(aircraftId) {
  // Une Server Action est une adresse publique : elle vérifie elle-même la session.
  const user = await getCurrentUser()
  if (!user) redirect(loginUrl('/hangar'))

  if (typeof aircraftId !== 'string' || aircraftId === '') {
    return { error: 'Avion inconnu.' }
  }

  const supabase = await createClient()

  // Suppression de toutes les photos de cet avion ; .select renvoie leurs
  // chemins, pour effacer ensuite les fichiers. Le filtre user_id double la RLS.
  const { data: removed, error } = await supabase
    .from('photos')
    .delete()
    .eq('user_id', user.id)
    .eq('aircraft_id', aircraftId)
    .select('storage_path')

  if (error) {
    console.error('removeCapture : suppression impossible :', error.message)
    return { error: 'Le retrait a échoué. Réessaie dans un instant.' }
  }

  const paths = (removed ?? []).map(row => row.storage_path)
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage.from(PHOTO_BUCKET).remove(paths)
    if (storageError) {
      // L'avion est bien retiré ; seuls les fichiers restent. On le note pour les nettoyer.
      console.error(`removeCapture : photos ${paths.join(', ')} non supprimées :`, storageError.message)
    }
  }

  // Déjà retiré (double appui, autre onglet) : même issue, retour au Hangar
  redirect('/hangar')
}
