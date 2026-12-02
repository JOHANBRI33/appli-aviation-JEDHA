/**
 * lib/profile-photo-storage.js — emplacement de la photo de profil
 *
 * Partagé par le navigateur (lib/profile-photo.js) et le serveur (lib/auth.js,
 * suppression du compte), sans rien importer d'autre.
 * Un seul fichier par utilisateur, au chemin exact imposé par la base
 * (migration 010) : <user_id>/photo.webp.
 */

export const PROFILE_PHOTO_BUCKET = 'profile-photos';

/** Chemin de la photo d'un utilisateur (le seul autorisé par la base). */
export function profilePhotoPath(userId) {
  return `${userId}/photo.webp`;
}
