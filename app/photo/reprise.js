/**
 * app/photo/reprise.js — garder un résultat le temps de se connecter (navigateur)
 *
 * Deux cas :
 *   - un visiteur sans compte touche « Crée ton compte pour garder cet avion »
 *     (ou « J'ai déjà un compte ») : au retour, l'avion est ajouté au Hangar
 *     tout seul (autoSave) ;
 *   - la session d'un compte expire entre l'analyse et « Ajouter à mon
 *     Hangar » : au retour, le résultat réapparaît et l'utilisateur
 *     retouche le bouton.
 * Avant d'envoyer sur /inscription ou /connexion, on garde la photo réduite
 * et le résultat ; au retour sur /photo?reprise=1, l'écran du résultat
 * réapparaît sans relancer d'analyse (ni consommer de quota Gemini).
 *
 * localStorage (et non sessionStorage) : le lien de confirmation de
 * l'inscription s'ouvre souvent dans un NOUVEL onglet, qui doit retrouver la
 * photo. Seulement dans ce navigateur : sur un autre appareil, rien n'est
 * retrouvé. Gardé 24 h au maximum, effacé dès qu'il est relu.
 *
 * localStorage peut être indisponible ou plein (navigation privée, quota) :
 * chaque lecture et écriture est protégée, rien ne plante, et l'écran
 * propose alors simplement de reprendre la photo.
 */

const STORAGE_KEY = 'flight-hunter:capture-en-attente'
const MAX_AGE_MS = 24 * 60 * 60 * 1000 // 24 h

/**
 * Garde le résultat en cours.
 * @param {{ result: object, aircraftId: string, chosenByUser: boolean, place: string,
 *           photo: Blob, attemptId: string, autoSave?: boolean }} pending
 * @returns {Promise<boolean>} false si localStorage est indisponible ou plein
 */
export async function savePending({ photo, ...rest }) {
  try {
    const photoDataUrl = await blobToDataUrl(photo)
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, photoDataUrl, savedAt: Date.now() }))
    return true
  } catch (error) {
    console.warn('Résultat non conservé (localStorage indisponible ou plein) :', error)
    return false
  }
}

/**
 * Relit puis efface le résultat gardé (null s'il n'y en a pas, s'il est
 * illisible ou s'il a plus de 24 h).
 * @returns {Promise<{ result: object, aircraftId: string, chosenByUser: boolean, place: string,
 *                     photo: Blob, attemptId: string, autoSave: boolean } | null>}
 */
export async function takePending() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    localStorage.removeItem(STORAGE_KEY)
    if (!raw) return null

    const { photoDataUrl, savedAt, ...rest } = JSON.parse(raw)
    if (!(Date.now() - savedAt < MAX_AGE_MS)) return null
    if (!rest.result || !rest.aircraftId || !photoDataUrl) return null
    const photo = await (await fetch(photoDataUrl)).blob()
    return { ...rest, autoSave: rest.autoSave === true, photo }
  } catch (error) {
    console.warn('Résultat gardé illisible :', error)
    return null
  }
}

/**
 * Efface un résultat gardé depuis plus de 24 h (inscription abandonnée) :
 * la photo ne reste pas indéfiniment dans le navigateur.
 */
export function dropExpiredPending() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const { savedAt } = JSON.parse(raw)
    if (!(Date.now() - savedAt < MAX_AGE_MS)) localStorage.removeItem(STORAGE_KEY)
  } catch {
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* localStorage indisponible */ }
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
