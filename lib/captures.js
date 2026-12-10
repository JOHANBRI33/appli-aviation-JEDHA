import 'server-only'
import { createClient } from '@/lib/supabase/server'

/**
 * lib/captures.js — les avions du Hangar de l'utilisateur connecté (serveur uniquement)
 *
 * Depuis la migration 015, tout vient de la table photos (une ligne par
 * photo) et de la vue hangar (une ligne par avion vu, calculée à partir des
 * photos). Les fonctions gardent leurs noms et rendent les avions sous la
 * même forme qu'avant (« capture »), pour que les écrans changent le moins
 * possible. L'identifiant d'une capture est maintenant celui de l'avion.
 *
 * Tout passe par la session de l'utilisateur (client lib/supabase/server.js) :
 * la RLS de photos (et donc de la vue hangar) et du bucket « captures » ne
 * lui laisse voir que ses propres lignes et photos. Pas de clé service_role ici.
 *
 * Pas de 'use cache' : ces lectures dépendent des cookies. Les appeler dans
 * un composant enveloppé par <Suspense>, après requireUser (lib/auth.js).
 */

// Bucket privé des photos (supabase/migrations/003_users.sql)
export const PHOTO_BUCKET = 'captures'

// Durée de validité d'une adresse de photo : 1 heure. Passé ce délai,
// l'adresse ne marche plus ; la page en crée de nouvelles à chaque affichage.
const SIGNED_URL_SECONDS = 60 * 60

// Colonnes lues dans la vue hangar
const HANGAR_COLUMNS = 'aircraft_id, cover_path, place, first_seen_at, photo_count, earns_points'

/**
 * Une ligne de la vue hangar, sous la forme « capture » qu'attendent les écrans.
 * Tous les avions sont « vus en vrai » : la collection n'existe plus.
 */
function toCapture(row) {
  return {
    id: row.aircraft_id,
    aircraft_id: row.aircraft_id,
    status: 'seen',
    photo_path: row.cover_path,       // couverture
    place: row.place,
    seen_at: row.first_seen_at,       // date de la 1re photo = date de la carte
    created_at: row.first_seen_at,
    photo_count: row.photo_count,
    earns_points: row.earns_points,   // lu par earnsPoints (lib/points.js)
  }
}

/**
 * Tous les avions du Hangar de l'utilisateur connecté, les plus récents d'abord.
 * @returns {Promise<Array<{ id: string, aircraft_id: string, status: 'seen',
 *   photo_path: string, place: string | null, seen_at: string, created_at: string,
 *   photo_count: number, earns_points: boolean }>>}
 */
export async function getMyCaptures() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('hangar')
    .select(HANGAR_COLUMNS)
    .order('first_seen_at', { ascending: false })

  if (error) throw new Error(`Lecture du Hangar impossible : ${error.message}`)
  return data.map(toCapture)
}

/**
 * Un avion du Hangar de l'utilisateur connecté, ou null s'il ne l'a pas vu.
 * @param {string} aircraftId identifiant du catalogue (ex. « rafale »)
 */
export async function getMyCapture(aircraftId) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('hangar')
    .select(HANGAR_COLUMNS)
    .eq('aircraft_id', aircraftId)
    .maybeSingle()

  if (error) throw new Error(`Lecture de l'avion « ${aircraftId} » impossible : ${error.message}`)
  return data ? toCapture(data) : null
}

/**
 * Adresses temporaires (1 h) des photos privées, en un seul appel.
 * Une photo introuvable n'empêche pas la page de s'afficher : elle est
 * simplement absente du résultat (la vignette montre alors l'avion dessiné).
 *
 * @param {string[]} paths chemins dans le bucket (<user_id>/<fichier>)
 * @returns {Promise<Map<string, string>>} chemin → adresse signée
 */
export async function signPhotoUrls(paths) {
  const urls = new Map()
  const wanted = paths.filter(Boolean)
  if (wanted.length === 0) return urls

  const supabase = await createClient()
  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls(wanted, SIGNED_URL_SECONDS)

  if (error) {
    console.warn('signPhotoUrls : adresses des photos indisponibles :', error.message)
    return urls
  }
  for (const item of data) {
    if (item.signedUrl && !item.error) urls.set(item.path, item.signedUrl)
  }
  return urls
}

/**
 * Date d'une prise de vue, en heure de Paris (« 14 juin 2026 »).
 * Le fuseau est fixé pour que le serveur (Vercel, en UTC) et le téléphone
 * affichent le même jour.
 */
export const seenDateFr = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris',
})

/**
 * Galerie d'un avion vu en vrai : ses photos, de la plus ancienne à la plus
 * récente. position = rang d'affichage (1, 2, 3…).
 * @param {string} aircraftId identifiant de l'avion (= capture.id)
 * @returns {Promise<Array<{ id: string, photo_path: string, position: number, is_cover: boolean }>>}
 */
export async function getCapturePhotos(aircraftId) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('photos')
    .select('id, storage_path, is_cover')
    .eq('aircraft_id', aircraftId)
    .order('created_at')

  if (error) throw new Error(`Lecture de la galerie impossible : ${error.message}`)
  return data.map((photo, index) => ({
    id: photo.id,
    photo_path: photo.storage_path,
    position: index + 1,
    is_cover: photo.is_cover,
  }))
}
