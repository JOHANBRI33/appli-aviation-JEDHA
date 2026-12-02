/**
 * lib/profile-photo.js — photo de profil (navigateur)
 *
 * Préparation, envoi et suppression de la photo de profil, avec la session
 * de l'utilisateur et la RLS (migration 010). Un seul fichier par
 * utilisateur, toujours au même chemin <user_id>/photo.webp, remplacé sur
 * place. Visible uniquement par son propriétaire (adresse signée,
 * getMyProfilePhotoUrl dans lib/auth.js).
 */

import imageCompression from 'browser-image-compression';
import { createClient } from '@/lib/supabase/client';
import { PROFILE_PHOTO_BUCKET, profilePhotoPath } from '@/lib/profile-photo-storage';

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 Mo
const SIDE_PX = 512;

/** Message d'erreur si le fichier choisi ne convient pas, sinon null. */
export function checkFile(file) {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Choisis une photo en JPEG, WebP ou PNG.';
  if (file.size > MAX_INPUT_BYTES) return 'Cette photo est trop lourde : 5 Mo maximum.';
  return null;
}

/**
 * Réduit la photo, puis la recadre au centre en carré de 512 px.
 * WebP ; JPEG si le navigateur ne sait pas produire de WebP (anciens Safari),
 * gardé au même chemin : le navigateur l'affiche d'après son contenu.
 * Fond blanc sous les zones transparentes d'un PNG.
 * @returns {Promise<Blob>}
 */
export async function prepareProfilePhoto(file) {
  // 1. Réduction (et orientation de l'appareil photo) par browser-image-compression
  const reduced = await imageCompression(file, { maxWidthOrHeight: 1024, useWebWorker: true });

  // 2. Carré recadré au centre
  const bitmap = await createImageBitmap(reduced);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIDE_PX;
  canvas.height = SIDE_PX;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, SIDE_PX, SIDE_PX);
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side,
    0, 0, SIDE_PX, SIDE_PX,
  );
  bitmap.close();

  const toBlob = type => new Promise(resolve => canvas.toBlob(resolve, type, 0.85));
  const webp = await toBlob('image/webp');
  if (webp?.type === 'image/webp') return webp;
  const jpeg = await toBlob('image/jpeg');
  if (!jpeg) throw new Error('conversion de la photo impossible');
  return jpeg;
}

/** Utilisateur de la session, ou null (session expirée). */
async function currentUser(supabase) {
  const { data: { user } = {} } = await supabase.auth.getUser();
  return user ?? null;
}

/**
 * Envoie (ou remplace) la photo, puis l'enregistre dans le profil.
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function uploadProfilePhoto(photo) {
  const supabase = createClient();
  const user = await currentUser(supabase);
  if (!user) return { ok: false, error: 'Ta session a expiré. Reconnecte-toi pour changer ta photo.' };

  const path = profilePhotoPath(user.id);
  const { error: uploadError } = await supabase.storage
    .from(PROFILE_PHOTO_BUCKET)
    .upload(path, photo, { contentType: photo.type, upsert: true, cacheControl: '0' });
  if (uploadError) {
    console.error('Photo de profil non envoyée :', uploadError.message);
    return { ok: false, error: 'L’envoi de ta photo a échoué. Réessaie dans un instant.' };
  }

  const { error } = await supabase.from('profiles').update({ photo_path: path }).eq('id', user.id);
  if (error) {
    console.error('Photo de profil non enregistrée :', error.code, error.message);
    return { ok: false, error: 'Ta photo n’a pas pu être enregistrée. Réessaie dans un instant.' };
  }
  return { ok: true };
}

/**
 * Efface le fichier, puis retire la photo du profil (retour à l'avatar).
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function removeProfilePhoto() {
  const supabase = createClient();
  const user = await currentUser(supabase);
  if (!user) return { ok: false, error: 'Ta session a expiré. Reconnecte-toi pour supprimer ta photo.' };

  const { error: removeError } = await supabase.storage
    .from(PROFILE_PHOTO_BUCKET)
    .remove([profilePhotoPath(user.id)]);
  if (removeError) {
    console.error('Photo de profil non supprimée :', removeError.message);
    return { ok: false, error: 'La suppression de ta photo a échoué. Réessaie dans un instant.' };
  }

  const { error } = await supabase.from('profiles').update({ photo_path: null }).eq('id', user.id);
  if (error) {
    console.error('Profil non mis à jour :', error.code, error.message);
    return { ok: false, error: 'Ta photo est effacée, mais ton profil n’a pas pu être mis à jour. Réessaie.' };
  }
  return { ok: true };
}
