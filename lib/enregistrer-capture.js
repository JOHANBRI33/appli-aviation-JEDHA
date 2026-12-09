/**
 * lib/enregistrer-capture.js — « Ajouter à mon Hangar » après une photo (navigateur)
 *
 * L'envoi des photos et la création de la capture se font depuis le
 * navigateur, avec la session de l'utilisateur : la RLS des tables captures
 * et capture_photos, et celle du bucket « captures », ne l'autorisent qu'à
 * écrire chez lui. Pas de clé service_role (décision d'équipe, feat/utilisateurs).
 *
 * L'utilisateur garde 1 à 3 photos du même avion et choisit sa couverture
 * (app/photo). Seules ces photos sont envoyées. La couverture devient
 * captures.photo_path ; toutes, couverture comprise, vont dans capture_photos
 * (migration 012).
 *
 * Étapes :
 *   1. l'avion est-il déjà dans le Hangar ?
 *      - déjà vu en vrai → les photos s'ajoutent à sa galerie, sans points
 *        (3 au total au plus ; au-delà, rien n'est envoyé) ;
 *      - dans la collection → il passe en « vu en vrai », avec les points ;
 *   2. envoi des photos, sans upsert : une photo existante n'est jamais écrasée ;
 *   3. création de la capture « seen » (ou passage collection → seen) ; si la
 *      base refuse, les photos envoyées sont supprimées (pas de fichier orphelin) ;
 *   4. création de la galerie. Si elle échoue, l'avion reste dans le Hangar
 *      avec sa couverture, et les autres photos sont supprimées.
 *
 * Réseau faible (meeting aérien) : chaque appel a un délai maximum. Le nom
 * de chaque photo vient de `attemptId` (fixé une fois par série) et de sa
 * place dans la série : un nouvel essai réutilise les mêmes noms. Si un essai
 * précédent avait en fait abouti, on le reconnaît (fichier déjà présent,
 * capture ou galerie qui pointe vers ces photos) au lieu de créer un doublon.
 *
 * Sans la migration 012 (table capture_photos absente) : seule la couverture
 * est gardée, comme avant.
 */

import { createClient } from '@/lib/supabase/client'
import { percentToRatio } from '@/lib/niveaux-identification'

// Bucket privé des photos (supabase/migrations/003_users.sql)
const PHOTO_BUCKET = 'captures'

// 3 photos au plus par avion gardées par l'appli (décision du 09/12/2026) ;
// la base en accepte 5 (contrainte de capture_photos, migration 012)
export const MAX_PHOTOS_PER_CAPTURE = 3

// Délais maximum : lecture et écriture en base, envoi d'une photo (~200 Ko)
const DB_TIMEOUT_MS = 15_000
const UPLOAD_TIMEOUT_MS = 30_000

// Une ligne existe déjà (code Postgres)
const UNIQUE_VIOLATION = '23505'
// Colonne inconnue de l'API (PostgREST) : migration 011 pas encore exécutée
const UNKNOWN_COLUMN = 'PGRST204'
// Table inconnue (PostgREST, puis Postgres) : migration 012 pas encore exécutée
const UNKNOWN_TABLE = new Set(['PGRST205', '42P01'])

const NETWORK_MESSAGE = 'Réseau trop faible : tes photos n’ont pas pu être envoyées. Réessaie.'
const SERVER_MESSAGE = 'L’ajout à ton Hangar a échoué. Réessaie dans un instant.'
const GALLERY_MESSAGE = 'L’avion est dans ton Hangar avec ta photo de couverture, mais les autres photos n’ont pas pu être ajoutées.'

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
 * @param {object} [capture.identification] ce que Gemini avait proposé (migration 011) :
 * @param {string|null}  capture.identification.level        'categorie' | 'famille' | 'modele' | 'appareil'
 * @param {string|null}  capture.identification.proposedName 1er candidat, nommé par Gemini
 * @param {string|null}  capture.identification.proposedId   1er candidat dans le catalogue
 * @param {string[]}     capture.identification.proposedIds  candidats rattachés au catalogue :
 *                       l'avion retenu ne rapporte des points que s'il en fait partie
 * @param {number|null}  capture.identification.confidence   confiance du 1er candidat, de 0 à 100
 * @returns {Promise<
 *   { status: 'added', warning?: string } |   // vu en vrai pour la première fois : points gagnés
 *   { status: 'gallery-added', count: number } | // déjà vu : photos ajoutées à sa galerie, sans points
 *   { status: 'gallery-full', room: number } |   // déjà vu : plus assez de place, rien n'est envoyé
 *   { status: 'already-seen' } |              // déjà vu, galerie indisponible : rien n'a changé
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

  // Chemins des photos gardées, couverture en premier (elle aura la position 1)
  const kept = photos
    .slice(0, MAX_PHOTOS_PER_CAPTURE)
    .map(photo => ({ ...photo, path: `${user.id}/${attemptId}-${photo.key}.jpg` }))
  if (kept.length === 0) return { status: 'error', message: SERVER_MESSAGE }
  kept.sort((a, b) => (a.key === coverKey ? -1 : b.key === coverKey ? 1 : 0))
  const cover = kept[0]

  // 1. Déjà dans le Hangar ?
  const existing = await findCapture(supabase, aircraftId)
  if (existing.error) return failure('lecture du Hangar', existing.error)

  if (existing.capture?.status === 'seen') {
    // Capture créée par un essai précédent de CETTE série (sa couverture est
    // l'une de nos photos) : c'est bien un ajout, on termine sa galerie
    if (kept.some(photo => photo.path === existing.capture.photo_path)) {
      const gallery = await completeGallery(supabase, existing.capture.id, kept)
      return gallery.ok || gallery.missing ? { status: 'added' } : { status: 'added', warning: GALLERY_MESSAGE }
    }
    return addToGallery(supabase, existing.capture.id, kept)
  }

  // 2. Envoi des photos. Jamais d'écrasement (et le bucket n'a pas de
  //    politique UPDATE : un upsert serait refusé de toute façon).
  const upload = await uploadPhotos(supabase, kept)
  if (upload.error) {
    await removePhotos(supabase, upload.sent)
    return failure('envoi des photos', upload.error)
  }

  // 3. Capture « vu en vrai ». Lieu vide → null ; user_id et seen_at sont
  //    remplis par la base (valeur par défaut et trigger).
  //    confidence : 0–100 (Gemini) → 0–1 (colonne), par percentToRatio.
  const fields = {
    status: 'seen',
    photo_path: cover.path,
    place: place?.trim() ? place.trim().slice(0, 120) : null,
    confidence: percentToRatio(identification?.confidence),
  }
  // Colonnes de la migration 011 (proposed_aircraft_ids décide des points)
  // Aucun candidat de Gemini : proposed_name = null (jamais '', la colonne
  // exige 1 à 120 caractères) et proposed_aircraft_ids = [] (envoyé comme
  // '{}' : 0 point, alors que null donnerait les points, voir earnsPoints).
  // Sans identification du tout, on écrit aussi [] : jamais de points par défaut.
  const proposal = {
    identification_level: identification?.level ?? null,
    proposed_name: identification?.proposedName?.trim().slice(0, 120) || null,
    proposed_aircraft_id: identification?.proposedId || null,
    proposed_aircraft_ids: Array.isArray(identification?.proposedIds)
      ? identification.proposedIds.filter(Boolean).slice(0, 3)
      : [],
  }

  const write = values => withTimeout(
    (existing.capture
      ? supabase                       // dans la collection → vu en vrai
          .from('captures')
          .update(values)
          .eq('user_id', user.id)
          .eq('aircraft_id', aircraftId)
      : supabase
          .from('captures')
          .insert({ aircraft_id: aircraftId, ...values })
    ).select('id').single(),
    DB_TIMEOUT_MS,
  )

  let { data: saved, error: saveError } = await write({ ...fields, ...proposal })
  // Migration 011 pas encore exécutée : on enregistre sans ces colonnes
  if (saveError?.code === UNKNOWN_COLUMN) {
    console.warn('saveSeenCapture : migration 011 absente, capture enregistrée sans la proposition de Gemini')
    ;({ data: saved, error: saveError } = await write(fields))
  }

  if (saveError) {
    // La base a refusé : on supprime les photos qu'on vient d'envoyer
    await removePhotos(supabase, kept.map(photo => photo.path))

    // Vu en vrai entre-temps (autre onglet) : on relit l'état réel
    if (saveError.code === UNIQUE_VIOLATION || saveError.message?.includes('déjà vu en vrai')) {
      const again = await findCapture(supabase, aircraftId)
      if (again.capture?.status === 'seen') return addToGallery(supabase, again.capture.id, kept)
    }
    return failure('création de la capture', saveError)
  }

  // 4. Galerie (couverture comprise). Échec : l'avion reste avec sa couverture.
  const gallery = await completeGallery(supabase, saved.id, kept)
  if (gallery.ok) return { status: 'added' }

  await removePhotos(supabase, kept.slice(1).map(photo => photo.path))
  if (gallery.missing) return { status: 'added' }   // migration 012 absente : couverture seule, comme avant
  return { status: 'added', warning: kept.length > 1 ? GALLERY_MESSAGE : undefined }
}

/**
 * Avion déjà vu en vrai : ajoute les photos à sa galerie, sans points.
 * 3 photos au plus au total : au-delà, rien n'est envoyé.
 */
async function addToGallery(supabase, captureId, kept) {
  const current = await readGallery(supabase, captureId)
  if (current.missing) return { status: 'already-seen' }   // migration 012 absente : comme avant
  if (current.error) return failure('lecture de la galerie', current.error)

  // Photos de cette série déjà dans la galerie : un essai précédent a abouti
  const known = new Set(current.rows.map(row => row.photo_path))
  const fresh = kept.filter(photo => !known.has(photo.path))
  const alreadyAdded = kept.length - fresh.length
  if (fresh.length === 0) return { status: 'gallery-added', count: alreadyAdded }

  const room = MAX_PHOTOS_PER_CAPTURE - current.rows.length
  if (fresh.length > room) return { status: 'gallery-full', room: Math.max(0, room) }

  const upload = await uploadPhotos(supabase, fresh)
  if (upload.error) {
    await removePhotos(supabase, upload.sent)
    return failure('envoi des photos', upload.error)
  }

  const gallery = await completeGallery(supabase, captureId, fresh, current.rows)
  if (!gallery.ok) {
    await removePhotos(supabase, fresh.map(photo => photo.path))
    return failure('ajout à la galerie', gallery.error ?? new Error('galerie indisponible'))
  }
  return { status: 'gallery-added', count: kept.length }
}

/**
 * Crée les lignes capture_photos qui manquent, aux premières positions libres
 * (1 à 3), dans l'ordre de `photos`. Une ligne déjà présente (essai précédent)
 * est ignorée.
 * @returns {Promise<{ ok: boolean, missing?: boolean, error?: object }>}
 */
async function completeGallery(supabase, captureId, photos, knownRows = null) {
  const current = knownRows ? { rows: knownRows } : await readGallery(supabase, captureId)
  if (current.missing) return { ok: false, missing: true }
  if (current.error) return { ok: false, error: current.error }

  const known = new Set(current.rows.map(row => row.photo_path))
  const used = new Set(current.rows.map(row => row.position))
  for (const photo of photos) {
    if (known.has(photo.path)) continue
    let position = 1
    while (used.has(position)) position++
    if (position > MAX_PHOTOS_PER_CAPTURE) return { ok: false, error: new Error('galerie pleine') }

    const { error } = await withTimeout(
      supabase.from('capture_photos').insert({ capture_id: captureId, photo_path: photo.path, position }),
      DB_TIMEOUT_MS,
    )
    if (error && UNKNOWN_TABLE.has(error.code)) return { ok: false, missing: true }
    if (error && error.code !== UNIQUE_VIOLATION) return { ok: false, error }
    used.add(position)
  }
  return { ok: true }
}

/** Photos de la galerie d'une capture ; missing = migration 012 absente. */
async function readGallery(supabase, captureId) {
  const { data, error } = await withTimeout(
    supabase.from('capture_photos').select('photo_path, position').eq('capture_id', captureId),
    DB_TIMEOUT_MS,
  )
  if (error && UNKNOWN_TABLE.has(error.code)) return { missing: true }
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

/** Capture de cet avion dans le Hangar (RLS : seulement celles de l'utilisateur). */
async function findCapture(supabase, aircraftId) {
  const { data, error } = await withTimeout(
    supabase.from('captures').select('id, status, photo_path').eq('aircraft_id', aircraftId).maybeSingle(),
    DB_TIMEOUT_MS,
  )
  return { capture: data, error }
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
