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
 * Garde le résultat en cours, avec les photos gardées par l'utilisateur.
 * Si localStorage manque de place pour toutes les photos, on garde la
 * couverture seule (partial = true au retour).
 * @param {{ result: object, aircraftId: string, chosenByUser: boolean, place: string,
 *           photos: Array<{ key: number, blob: Blob }>, coverKey: number,
 *           attemptId: string, autoSave?: boolean }} pending
 * @returns {Promise<boolean>} false si localStorage est indisponible ou plein
 */
export async function savePending({ photos, coverKey, ...rest }) {
  try {
    const encoded = await Promise.all(
      photos.map(async ({ key, blob }) => ({ key, dataUrl: await blobToDataUrl(blob) })),
    )
    const write = list => localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...rest, coverKey, photos: list, partial: list.length < encoded.length, savedAt: Date.now() }),
    )
    try {
      write(encoded)
    } catch {
      // Trop lourd pour localStorage : la couverture seule
      write(encoded.filter(photo => photo.key === coverKey).slice(0, 1))
    }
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
 *                     photos: Array<{ key: number, blob: Blob }>, coverKey: number,
 *                     partial: boolean, attemptId: string, autoSave: boolean } | null>}
 */
export async function takePending() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    localStorage.removeItem(STORAGE_KEY)
    if (!raw) return null

    const { photos: stored, photoDataUrl, savedAt, ...rest } = JSON.parse(raw)
    if (!(Date.now() - savedAt < MAX_AGE_MS)) return null
    // Version précédente : une seule photo (photoDataUrl)
    const list = Array.isArray(stored) ? stored : photoDataUrl ? [{ key: 0, dataUrl: photoDataUrl }] : []
    if (!rest.result || !rest.aircraftId || list.length === 0) return null

    const photos = await Promise.all(
      list.map(async ({ key, dataUrl }) => ({ key, blob: await (await fetch(dataUrl)).blob() })),
    )
    const coverKey = photos.some(photo => photo.key === rest.coverKey) ? rest.coverKey : photos[0].key
    return { ...rest, coverKey, partial: rest.partial === true, autoSave: rest.autoSave === true, photos }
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
