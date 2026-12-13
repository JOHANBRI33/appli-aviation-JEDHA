import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PROFILE_PHOTO_BUCKET } from '@/lib/profile-photo-storage'
import { loginUrl } from '@/lib/redirection'

/**
 * lib/auth.js — qui est connecté ? (serveur uniquement)
 *
 * Toutes les pages et routes passent par ici pour lire la session, au lieu
 * de faire confiance au seul proxy.js. getClaims() vérifie la signature du
 * jeton : un cookie bricolé est refusé.
 *
 * Avec cacheComponents, lire la session (donc les cookies) n'est possible
 * qu'à l'intérieur d'un <Suspense> : appeler ces fonctions dans un composant
 * enveloppé par Suspense, jamais au premier niveau d'une page.
 */

/**
 * Utilisateur connecté, ou null.
 * Le pseudo n'est pas ici : il se lit dans la table profiles (getMyProfile),
 * seule source à jour (les métadonnées d'inscription ne bougent plus).
 * @returns {Promise<{ id: string, email: string | null } | null>}
 */
export async function getCurrentUser() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (!claims?.sub) return null

  return { id: claims.sub, email: claims.email ?? null }
}

/**
 * Profil public de l'utilisateur connecté (pseudo et numéro d'avatar), ou null.
 * Colonnes nommées : un select('*') sur profiles est refusé (droits par colonne).
 * @param {string} userId identifiant renvoyé par getCurrentUser / requireUser
 * @returns {Promise<{ id: string, username: string, avatar: number | null } | null>}
 */
export async function getMyProfile(userId) {
  const supabase = await createClient()
  const read = columns => supabase.from('profiles').select(columns).eq('id', userId).maybeSingle()

  let { data, error } = await read('id, username, avatar')
  // Colonne avatar absente (migration 009 pas encore exécutée) : on lit le
  // profil sans elle, l'appli affiche alors l'initiale du pseudo
  if (error?.code === '42703') ({ data, error } = await read('id, username'))

  if (error) throw new Error(`Lecture du profil impossible : ${error.message}`)
  return data && { avatar: null, ...data }
}

/**
 * Adresse signée (1 h) de la photo de profil de l'utilisateur connecté, ou
 * null (pas de photo, ou migration 010 pas encore exécutée).
 * Visible uniquement par son propriétaire : à n'utiliser que pour lui
 * afficher SA photo, jamais pour quelqu'un d'autre (classement…).
 * @returns {Promise<string | null>}
 */
export async function getMyProfilePhotoUrl() {
  const supabase = await createClient()
  const { data: path, error } = await supabase.rpc('my_profile_photo_path')
  if (error || !path) return null

  const { data } = await supabase.storage.from(PROFILE_PHOTO_BUCKET).createSignedUrl(path, 60 * 60)
  return data?.signedUrl ?? null
}

/**
 * Utilisateur connecté, sinon redirection vers /connexion, qui ramènera
 * ensuite à `nextPath`.
 * @param {string} nextPath page où revenir après la connexion
 */
export async function requireUser(nextPath) {
  const user = await getCurrentUser()
  if (!user) redirect(loginUrl(nextPath))
  return user
}

/** Adresse de l'écran « Choisis ton pseudo », qui ramènera ensuite à `nextPath`. */
export function chooseUsernameUrl(nextPath) {
  return `/choisir-pseudo?suivant=${encodeURIComponent(nextPath)}`
}

/**
 * Utilisateur connecté ET son profil. Sans session → /connexion ; compte
 * sans profil (créé avant la migration 003 ou par première connexion Google) → /choisir-pseudo. Sans
 * profil, rien ne peut entrer dans le Hangar (captures.user_id → profiles.id).
 * @param {string} nextPath page où revenir ensuite
 * @returns {Promise<{ user: { id: string, email: string | null }, profile: { id: string, username: string } }>}
 */
export async function requireProfile(nextPath) {
  const user = await requireUser(nextPath)
  const profile = await getMyProfile(user.id)
  if (!profile) redirect(chooseUsernameUrl(nextPath))
  return { user, profile }
}
