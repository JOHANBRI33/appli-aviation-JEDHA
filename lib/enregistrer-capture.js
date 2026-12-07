/**
 * lib/enregistrer-capture.js — « Ajouter à mon Hangar » après une photo (navigateur)
 *
 * L'envoi de la photo et la création de la capture se font depuis le
 * navigateur, avec la session de l'utilisateur : la RLS de la table captures
 * et du bucket « captures » ne l'autorise qu'à écrire chez lui. Pas de clé
 * service_role (décision d'équipe, feat/utilisateurs).
 *
 * Étapes :
 *   1. l'avion est-il déjà dans le Hangar ?
 *      - déjà vu en vrai → rien n'est envoyé, on garde la première photo
 *        (« Déjà dans ton Hangar », aucun point) ;
 *      - dans la collection → il passe en « vu en vrai », avec les points ;
 *   2. envoi de la photo, sans upsert : une photo existante n'est jamais écrasée ;
 *   3. création de la capture « seen » (ou passage collection → seen) ; si la
 *      base refuse, la photo envoyée est supprimée (pas de fichier orphelin).
 *
 * Réseau faible (meeting aérien) : chaque appel a un délai maximum. Le nom
 * de la photo vient de `attemptId`, fixé une fois par photo : un nouvel essai
 * réutilise le même nom. Si un essai précédent avait en fait abouti, on le
 * reconnaît (fichier déjà présent, capture qui pointe vers cette photo) au
 * lieu de créer un doublon ou d'annoncer « déjà vu » à tort.
 */

import { createClient } from '@/lib/supabase/client'
import { percentToRatio } from '@/lib/niveaux-identification'

// Bucket privé des photos (supabase/migrations/003_users.sql)
const PHOTO_BUCKET = 'captures'

// Délais maximum : lecture et écriture en base, envoi de la photo (~200 Ko)
const DB_TIMEOUT_MS = 15_000
const UPLOAD_TIMEOUT_MS = 30_000

// Une ligne existe déjà pour cet avion (code Postgres)
const UNIQUE_VIOLATION = '23505'
// Colonne inconnue de l'API (PostgREST) : migration 011 pas encore exécutée
const UNKNOWN_COLUMN = 'PGRST204'

const NETWORK_MESSAGE = 'Réseau trop faible : ta photo n’a pas pu être envoyée. Réessaie.'
const SERVER_MESSAGE = 'L’ajout à ton Hangar a échoué. Réessaie dans un instant.'

/**
 * Identifiant aléatoire pour le nom de la photo. crypto.randomUUID n'existe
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
 * @param {Blob}   capture.photo        photo réduite (JPEG)
 * @param {string} capture.attemptId    fixé une fois par photo (newAttemptId)
 * @param {string} [capture.place]      lieu en texte libre (facultatif)
 * @param {object} [capture.identification] ce que Gemini avait proposé (migration 011) :
 * @param {string|null}  capture.identification.level        'categorie' | 'famille' | 'modele' | 'appareil'
 * @param {string|null}  capture.identification.proposedName 1er candidat, nommé par Gemini
 * @param {string|null}  capture.identification.proposedId   1er candidat dans le catalogue
 * @param {string[]}     capture.identification.proposedIds  candidats rattachés au catalogue :
 *                       l'avion retenu ne rapporte des points que s'il en fait partie
 * @param {number|null}  capture.identification.confidence   confiance du 1er candidat, de 0 à 100
 * @returns {Promise<
 *   { status: 'added' } |            // vu en vrai pour la première fois : points gagnés
 *   { status: 'already-seen' } |     // déjà vu en vrai : rien n'a changé
 *   { status: 'logged-out' } |       // session expirée : il faut se reconnecter
 *   { status: 'error', message: string }
 * >}
 */
export async function saveSeenCapture({ aircraftId, photo, attemptId, place, identification }) {
  try {
    return await save({ aircraftId, photo, attemptId, place, identification })
  } catch (error) {
    // Délai dépassé ou coupure réseau : rien n'est supprimé, car l'envoi a
    // peut-être abouti. Le nouvel essai le reconnaîtra (même attemptId).
    console.warn('saveSeenCapture : réseau', error)
    return { status: 'error', message: NETWORK_MESSAGE }
  }
}

async function save({ aircraftId, photo, attemptId, place, identification }) {
  const supabase = createClient()

  // getUser() interroge Supabase : une session expirée est bien détectée
  const { data: { user } = {} } = await withTimeout(supabase.auth.getUser(), DB_TIMEOUT_MS)
  if (!user) return { status: 'logged-out' }

  const photoPath = `${user.id}/${attemptId}.jpg`

  // 1. Déjà dans le Hangar ?
  const existing = await findCapture(supabase, aircraftId)
  if (existing.error) return failure('lecture du Hangar', existing.error)
  if (existing.capture?.status === 'seen') {
    // Capture créée par un essai précédent de CETTE photo : c'est bien un ajout
    return { status: existing.capture.photo_path === photoPath ? 'added' : 'already-seen' }
  }

  // 2. Envoi de la photo. Jamais d'écrasement (et le bucket n'a pas de
  //    politique UPDATE : un upsert serait refusé de toute façon). « Déjà
  //    présente » = envoyée par un essai précédent : on continue.
  const { error: uploadError } = await withTimeout(
    supabase.storage
      .from(PHOTO_BUCKET)
      .upload(photoPath, photo, { contentType: 'image/jpeg', upsert: false }),
    UPLOAD_TIMEOUT_MS,
  )
  if (uploadError && !isAlreadyUploaded(uploadError)) return failure('envoi de la photo', uploadError)

  // 3. Capture « vu en vrai ». Lieu vide → null ; user_id et seen_at sont
  //    remplis par la base (valeur par défaut et trigger).
  //    confidence : 0–100 (Gemini) → 0–1 (colonne), par percentToRatio.
  const fields = {
    status: 'seen',
    photo_path: photoPath,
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
    existing.capture
      ? supabase                       // dans la collection → vu en vrai
          .from('captures')
          .update(values)
          .eq('user_id', user.id)
          .eq('aircraft_id', aircraftId)
      : supabase
          .from('captures')
          .insert({ aircraft_id: aircraftId, ...values }),
    DB_TIMEOUT_MS,
  )

  let { error: saveError } = await write({ ...fields, ...proposal })
  // Migration 011 pas encore exécutée : on enregistre sans ces colonnes
  if (saveError?.code === UNKNOWN_COLUMN) {
    console.warn('saveSeenCapture : migration 011 absente, capture enregistrée sans la proposition de Gemini')
    ;({ error: saveError } = await write(fields))
  }

  if (!saveError) return { status: 'added' }

  // La base a refusé : on supprime la photo qu'on vient d'envoyer
  await removePhoto(supabase, photoPath)

  // Vu en vrai entre-temps (autre onglet) : on relit l'état réel
  if (saveError.code === UNIQUE_VIOLATION || saveError.message?.includes('déjà vu en vrai')) {
    const again = await findCapture(supabase, aircraftId)
    if (again.capture?.status === 'seen') return { status: 'already-seen' }
  }
  return failure('création de la capture', saveError)
}

/** Capture de cet avion dans le Hangar (RLS : seulement celles de l'utilisateur). */
async function findCapture(supabase, aircraftId) {
  const { data, error } = await withTimeout(
    supabase.from('captures').select('status, photo_path').eq('aircraft_id', aircraftId).maybeSingle(),
    DB_TIMEOUT_MS,
  )
  return { capture: data, error }
}

/** Le fichier existe déjà (409) : il vient d'un essai précédent avec le même nom. */
function isAlreadyUploaded(error) {
  return String(error.statusCode) === '409' || /already exists/i.test(error.message ?? '')
}

/** Supprime une photo envoyée ; un échec est seulement noté (fichier invisible des autres). */
async function removePhoto(supabase, photoPath) {
  try {
    const { error } = await withTimeout(supabase.storage.from(PHOTO_BUCKET).remove([photoPath]), DB_TIMEOUT_MS)
    if (error) console.error(`saveSeenCapture : photo ${photoPath} non supprimée :`, error.message)
  } catch (error) {
    console.error(`saveSeenCapture : photo ${photoPath} non supprimée :`, error)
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
