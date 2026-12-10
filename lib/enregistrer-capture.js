/**
 * lib/enregistrer-capture.js — « Ajouter à mon Hangar » après une photo (navigateur)
 *
 * L'envoi des photos et leur enregistrement se font depuis le navigateur,
 * avec la session de l'utilisateur : la RLS de la table photos et celle du
 * bucket « captures » ne l'autorisent qu'à écrire chez lui. Pas de clé
 * service_role (décision d'équipe, feat/utilisateurs).
 *
 * L'utilisateur garde 1 à 3 photos du même avion et choisit sa couverture
 * (app/photo). Seules ces photos sont envoyées. Depuis la migration 015,
 * chaque photo est UNE ligne de la table photos (avion, fichier, couverture,
 * réponse de Gemini) : il n'y a plus de « capture » à créer à part.
 *
 * Étapes :
 *   1. quelles photos de cet avion sont déjà dans le Hangar ?
 *      - aucune (ou seulement celles d'un essai précédent de cette série) :
 *        l'avion arrive dans le Hangar, avec ses points ;
 *      - d'autres photos : il y était déjà, les nouvelles photos s'ajoutent
 *        à sa galerie (3 au total au plus ; au-delà, rien n'est envoyé) ;
 *   2. envoi des fichiers, sans upsert : une photo existante n'est jamais écrasée ;
 *   3. enregistrement des lignes, toutes en une fois : soit toutes passent,
 *      soit aucune. Si la base refuse, les fichiers envoyés sont supprimés
 *      (pas de fichier orphelin).
 *
 * Réseau faible (meeting aérien) : chaque appel a un délai maximum. Le nom
 * de chaque photo vient de `attemptId` (fixé une fois par série) et de sa
 * place dans la série : un nouvel essai réutilise les mêmes noms. Si un essai
 * précédent avait en fait abouti, on le reconnaît (fichier ou ligne déjà
 * présents) au lieu de créer un doublon.
 */

import { createClient } from '@/lib/supabase/client'
import { percentToRatio } from '@/lib/niveaux-identification'

// Bucket privé des photos (supabase/migrations/003_users.sql)
const PHOTO_BUCKET = 'captures'

// 3 photos au plus par avion gardées par l'appli (décision du 09/12/2026) ;
// la base en accepte 5 (trigger photos_limit, migration 015)
export const MAX_PHOTOS_PER_CAPTURE = 3

// Délais maximum : lecture et écriture en base, envoi d'une photo (~200 Ko)
const DB_TIMEOUT_MS = 15_000
const UPLOAD_TIMEOUT_MS = 30_000

// Une ligne existe déjà (code Postgres) : même fichier enregistré par un essai précédent
const UNIQUE_VIOLATION = '23505'

const NETWORK_MESSAGE = 'Réseau trop faible : tes photos n’ont pas pu être envoyées. Réessaie.'
const SERVER_MESSAGE = 'L’ajout à ton Hangar a échoué. Réessaie dans un instant.'

/**
 * Identifiant aléatoire pour le nom des photos. crypto.randomUUID n'existe
 * que sur une adresse sécurisée (https ou localhost) : sur un téléphone qui
 * teste en http://192.168.x.x, on le fabrique avec getRandomValues.
 */
export function newAttemptId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Enregistre un avion vu en vrai dans le Hangar de l'utilisateur connecté.
 *
 * @param {object} capture
 * @param {string} capture.aircraftId   identifiant du catalogue (ex. « rafale »)
 * @param {Array<{ key: number, blob: Blob }>} capture.photos photos gardées (1 à 3),
 *                 réduites en JPEG ; key = place dans la série, stable d'un essai à l'autre
 * @param {number} capture.coverKey     key de la photo de couverture
 * @param {string} capture.attemptId    fixé une fois par série (newAttemptId)
 * @param {string} [capture.place]      lieu en texte libre (facultatif)
 * @param {object} [capture.identification] ce que Gemini avait proposé :
 * @param {string|null}  capture.identification.level        'categorie' | 'famille' | 'modele' | 'appareil'
 * @param {string|null}  capture.identification.proposedName 1er candidat, nommé par Gemini
 * @param {string|null}  capture.identification.proposedId   1er candidat dans le catalogue
 * @param {string[]}     capture.identification.proposedIds  candidats rattachés au catalogue :
 *                       l'avion retenu ne rapporte des points que s'il en fait partie
 * @param {number|null}  capture.identification.confidence   confiance du 1er candidat, de 0 à 100
 * @returns {Promise<
 *   { status: 'added' } |                     // nouvel avion dans le Hangar : points gagnés
 *   { status: 'gallery-added', count: number } | // déjà vu : photos ajoutées à sa galerie
 *   { status: 'gallery-full', room: number } |   // déjà vu : plus assez de place, rien n'est envoyé
 *   { status: 'logged-out' } |                // session expirée : il faut se reconnecter
 *   { status: 'error', message: string }
 * >}
 */
export async function saveSeenCapture(capture) {
  try {
    return await save(capture)
  } catch (error) {
    // Délai dépassé ou coupure réseau : rien n'est supprimé, car l'envoi a
    // peut-être abouti. Le nouvel essai le reconnaîtra (même attemptId).
    console.warn('saveSeenCapture : réseau', error)
    return { status: 'error', message: NETWORK_MESSAGE }
  }
}

async function save({ aircraftId, photos, coverKey, attemptId, place, identification }) {
  const supabase = createClient()

  // getUser() interroge Supabase : une session expirée est bien détectée
  const { data: { user } = {} } = await withTimeout(supabase.auth.getUser(), DB_TIMEOUT_MS)
  if (!user) return { status: 'logged-out' }

  // Chemins des photos gardées, couverture en premier
  const kept = photos
    .slice(0, MAX_PHOTOS_PER_CAPTURE)
    .map(photo => ({ ...photo, path: `${user.id}/${attemptId}-${photo.key}.jpg` }))
  if (kept.length === 0) return { status: 'error', message: SERVER_MESSAGE }
  kept.sort((a, b) => (a.key === coverKey ? -1 : b.key === coverKey ? 1 : 0))
  const keptPaths = new Set(kept.map(photo => photo.path))

  // 1. Photos de cet avion déjà dans le Hangar (RLS : seulement les siennes)
  const existing = await readPhotos(supabase, aircraftId)
  if (existing.error) return failure('lecture du Hangar', existing.error)

  // Les photos d'avant sont-elles toutes de CETTE série (essai précédent) ?
  // Alors c'est bien l'arrivée de l'avion dans le Hangar, pas un ajout.
  const firstTime = existing.rows.every(row => keptPaths.has(row.storage_path))
  const known = new Set(existing.rows.map(row => row.storage_path))
  const fresh = kept.filter(photo => !known.has(photo.path))

  if (!firstTime) {
    if (fresh.length === 0) return { status: 'gallery-added', count: kept.length }
    const room = MAX_PHOTOS_PER_CAPTURE - existing.rows.length
    if (fresh.length > room) return { status: 'gallery-full', room: Math.max(0, room) }
  }
  if (fresh.length === 0) return { status: 'added' }   // un essai précédent avait tout enregistré

  // 2. Envoi des fichiers. Jamais d'écrasement (et le bucket n'a pas de
  //    politique UPDATE : un upsert serait refusé de toute façon).
  const upload = await uploadPhotos(supabase, fresh)
  if (upload.error) {
    await removePhotos(supabase, upload.sent)
    return failure('envoi des photos', upload.error)
  }

  // 3. Une ligne par photo, toutes en une seule fois. user_id et created_at
  //    sont remplis par la base. Couverture : la photo choisie, seulement
  //    pour un nouvel avion (un avion déjà vu garde la sienne).
  const details = photoDetails(place, identification)
  const rows = fresh.map(photo => ({
    aircraft_id: aircraftId,
    storage_path: photo.path,
    is_cover: firstTime && photo.key === coverKey,
    ...details,
  }))

  const { error: saveError } = await withTimeout(supabase.from('photos').insert(rows), DB_TIMEOUT_MS)

  if (saveError) {
    // Mêmes fichiers enregistrés entre-temps par un autre essai : rien à refaire
    if (saveError.code === UNIQUE_VIOLATION) {
      const again = await readPhotos(supabase, aircraftId)
      const saved = new Set((again.rows ?? []).map(row => row.storage_path))
      if (fresh.every(photo => saved.has(photo.path))) {
        return firstTime ? { status: 'added' } : { status: 'gallery-added', count: kept.length }
      }
    }
    // La base a refusé : on supprime les fichiers qu'on vient d'envoyer
    await removePhotos(supabase, fresh.map(photo => photo.path))
    // Limite de 5 photos atteinte (trigger photos_limit, autre onglet par exemple)
    if (saveError.message?.includes('déjà 5 photos')) return { status: 'gallery-full', room: 0 }
    return failure('enregistrement des photos', saveError)
  }

  return firstTime ? { status: 'added' } : { status: 'gallery-added', count: kept.length }
}

/**
 * Lieu et réponse de Gemini, recopiés sur chaque photo de la série.
 * confidence : 0–100 (Gemini) → 0–1 (colonne), par percentToRatio.
 * Aucun candidat de Gemini : proposed_name = null (jamais '', la colonne
 * exige 1 à 120 caractères) et proposed_aircraft_ids = [] (envoyé comme
 * '{}' : 0 point, alors que null donnerait les points, voir earnsPoints).
 * Sans identification du tout, on écrit aussi [] : jamais de points par défaut.
 */
function photoDetails(place, identification) {
  return {
    place: place?.trim() ? place.trim().slice(0, 120) : null,
    confidence: percentToRatio(identification?.confidence),
    identification_level: identification?.level ?? null,
    proposed_name: identification?.proposedName?.trim().slice(0, 120) || null,
    proposed_aircraft_id: identification?.proposedId || null,
    proposed_aircraft_ids: Array.isArray(identification?.proposedIds)
      ? identification.proposedIds.filter(Boolean).slice(0, 3)
      : [],
  }
}

/** Photos de cet avion dans le Hangar de l'utilisateur (RLS : seulement les siennes). */
async function readPhotos(supabase, aircraftId) {
  const { data, error } = await withTimeout(
    supabase.from('photos').select('storage_path').eq('aircraft_id', aircraftId),
    DB_TIMEOUT_MS,
  )
  return { rows: data ?? [], error }
}

/** Envoie les photos une à une. « Déjà présente » = envoyée par un essai précédent. */
async function uploadPhotos(supabase, photos) {
  const sent = []
  for (const photo of photos) {
    const { error } = await withTimeout(
      supabase.storage
        .from(PHOTO_BUCKET)
        .upload(photo.path, photo.blob, { contentType: 'image/jpeg', upsert: false }),
      UPLOAD_TIMEOUT_MS,
    )
    if (error && !isAlreadyUploaded(error)) return { sent, error }
    sent.push(photo.path)
  }
  return { sent }
}

/** Le fichier existe déjà (409) : il vient d'un essai précédent avec le même nom. */
function isAlreadyUploaded(error) {
  return String(error.statusCode) === '409' || /already exists/i.test(error.message ?? '')
}

/** Supprime des photos envoyées ; un échec est seulement noté (fichiers invisibles des autres). */
async function removePhotos(supabase, paths) {
  if (paths.length === 0) return
  try {
    const { error } = await withTimeout(supabase.storage.from(PHOTO_BUCKET).remove(paths), DB_TIMEOUT_MS)
    if (error) console.error(`saveSeenCapture : photos ${paths.join(', ')} non supprimées :`, error.message)
  } catch (error) {
    console.error(`saveSeenCapture : photos ${paths.join(', ')} non supprimées :`, error)
  }
}

/** Rejette la promesse si elle dépasse `ms` millisecondes. */
function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Délai dépassé (${ms} ms)`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

function failure(step, error) {
  console.error(`saveSeenCapture : échec (${step}) :`, error.message)
  // supabase-js renvoie une coupure réseau comme une erreur (« Failed to fetch »)
  const network = /fetch|network/i.test(error.message ?? '')
  return { status: 'error', message: network ? NETWORK_MESSAGE : SERVER_MESSAGE }
}
