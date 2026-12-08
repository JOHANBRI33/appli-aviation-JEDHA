import 'server-only'
import { createClient } from '@/lib/supabase/server'

/**
 * lib/captures.js — les avions du Hangar de l'utilisateur connecté (serveur uniquement)
 *
 * Tout passe par la session de l'utilisateur (client lib/supabase/server.js) :
 * la RLS de la table captures et du bucket « captures » ne lui laisse voir
 * que ses propres lignes et photos. Pas de clé service_role ici.
 *
 * Pas de 'use cache' : ces lectures dépendent des cookies. Les appeler dans
 * un composant enveloppé par <Suspense>, après requireUser (lib/auth.js).
 */

// Bucket privé des photos (supabase/migrations/003_users.sql)
export const PHOTO_BUCKET = 'captures'

// Durée de validité d'une adresse de photo : 1 heure. Passé ce délai,
// l'adresse ne marche plus ; la page en crée de nouvelles à chaque affichage.
const SIGNED_URL_SECONDS = 60 * 60

const BASE_COLUMNS = 'id, aircraft_id, status, photo_path, place, confidence, seen_at, created_at'
// proposed_aircraft_ids (migration 011) décide des points (lib/points.js)
const CAPTURE_COLUMNS = `${BASE_COLUMNS}, proposed_aircraft_ids`

// Colonne inconnue (code Postgres) : migration 011 pas encore exécutée
const UNDEFINED_COLUMN = '42703'

/**
 * Lit les captures avec CAPTURE_COLUMNS ; si la migration 011 n'est pas
 * encore exécutée, relit sans la nouvelle colonne (chaque avion vu en vrai
 * rapporte alors ses points, comme avant).
 * @param {(columns: string) => PromiseLike<{ data, error }>} query
 */
export async function selectCaptures(query) {
  const first = await query(CAPTURE_COLUMNS)
  return first.error?.code === UNDEFINED_COLUMN ? query(BASE_COLUMNS) : first
}

/**
 * Toutes les captures de l'utilisateur connecté, les plus récentes d'abord.
 * @returns {Promise<Array<{ id: string, aircraft_id: string, status: 'seen' | 'collection',
 *   photo_path: string | null, place: string | null, confidence: number | null,
 *   seen_at: string | null, created_at: string, proposed_aircraft_ids?: string[] | null }>>}
 */
export async function getMyCaptures() {
  const supabase = await createClient()
  const { data, error } = await selectCaptures(columns =>
    supabase.from('captures').select(columns).order('created_at', { ascending: false }),
  )

  if (error) throw new Error(`Lecture du Hangar impossible : ${error.message}`)
  return data
}

/**
 * Capture d'un avion dans le Hangar de l'utilisateur connecté, ou null.
 * @param {string} aircraftId identifiant du catalogue (ex. « rafale »)
 */
export async function getMyCapture(aircraftId) {
  const supabase = await createClient()
  const { data, error } = await selectCaptures(columns =>
    supabase.from('captures').select(columns).eq('aircraft_id', aircraftId).maybeSingle(),
  )

  if (error) throw new Error(`Lecture de la capture « ${aircraftId} » impossible : ${error.message}`)
  return data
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

// Table inconnue (PostgREST, puis Postgres) : migration 012 pas encore exécutée
const UNKNOWN_TABLE = new Set(['PGRST205', '42P01'])

/**
 * Galerie d'un avion vu en vrai (table capture_photos, migration 012), dans
 * l'ordre des positions. null si la migration 012 n'est pas exécutée :
 * la fiche montre alors la couverture seule, comme avant.
 * @param {string} captureId
 * @returns {Promise<Array<{ id: string, photo_path: string, position: number }> | null>}
 */
export async function getCapturePhotos(captureId) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('capture_photos')
    .select('id, photo_path, position')
    .eq('capture_id', captureId)
    .order('position')

  if (error && UNKNOWN_TABLE.has(error.code)) return null
  if (error) throw new Error(`Lecture de la galerie impossible : ${error.message}`)
  return data
}

/**
 * Chemins des photos de la galerie d'un avion (pour les supprimer du bucket
 * avec la capture : la cascade efface les lignes, pas les fichiers).
 * Liste vide si la migration 012 n'est pas exécutée ou en cas d'erreur.
 * @param {object} supabase client avec la session de l'utilisateur
 * @param {string} aircraftId
 * @returns {Promise<string[]>}
 */
export async function galleryPathsFor(supabase, aircraftId) {
  const { data, error } = await supabase
    .from('capture_photos')
    .select('photo_path, captures!inner(aircraft_id)')
    .eq('captures.aircraft_id', aircraftId)
  if (error) {
    if (!UNKNOWN_TABLE.has(error.code)) console.warn('galleryPathsFor :', error.message)
    return []
  }
  return data.map(row => row.photo_path)
}
