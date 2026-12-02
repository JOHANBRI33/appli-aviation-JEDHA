/**
 * app/api/identifier/route.js
 *
 * Route serveur : reçoit une image, Gemini identifie librement l'avion
 * (sans catalogue imposé), puis la fiche est cherchée dans la table Supabase
 * « aircraft », sinon sur Wikidata + Commons. Un avion trouvé sur Wikidata
 * est ajouté au catalogue (verified = false) si Gemini est assez sûr de lui.
 *
 * SANS COMPTE AUTORISÉ, AVEC UNE LIMITE
 * Un visiteur peut identifier un avion sans compte. Chaque analyse consomme
 * notre quota Gemini : elle est comptée (lib/quota.js, table identify_usage),
 * 15 par heure et 50 par 24 h pour un visiteur, 30 et 100 pour un compte.
 * Limite atteinte → 429 avec un code (quota-visiteur / quota-compte) que
 * l'écran /photo traduit en message. Compteur injoignable → visiteur refusé
 * (503, quota-indisponible), compte accepté.
 *
 * Ajout au catalogue (verified = false) : seulement pour un compte. Un
 * visiteur voit la fiche lue sur Wikidata, sans rien ajouter.
 */

import { NextResponse } from 'next/server';
import { identifyAircraftFree, THINKING_LEVEL, SERVICE_OVERLOADED, UNKNOWN_ID } from '@/lib/identification';
import { fetchAircraftFiche } from '@/lib/wikidata';
import { addToCatalogue, findByNames, findByWikidataId } from '@/lib/catalogue';
import { getCurrentUser } from '@/lib/auth';
import { consumeIdentifyQuota, formatWait } from '@/lib/quota';

// Types MIME acceptés (le navigateur peut envoyer du HEIC mais ne peut pas
// toujours l'afficher — la validation côté serveur reste nécessaire)
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 Mo
// Confiance minimale pour ajouter au catalogue un avion qui n'y est pas :
// même seuil que l'écran photo (app/photo/PhotoClient.js), en dessous
// duquel l'utilisateur choisit parmi les suggestions.
const AUTO_ADD_MIN_CONFIDENCE = 0.7;
const VALID_THINKING_LEVELS = new Set(['minimal', 'low', 'medium', 'high']);

export async function POST(request) {
  // Visiteur (null) ou compte : décide de la limite et de l'ajout au catalogue
  const user = await getCurrentUser();

  // ── Lecture du formulaire multipart ────────────────────────────────────────
  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'La requête doit être de type multipart/form-data.' },
      { status: 400 }
    );
  }

  const imageFile = formData.get('image');
  if (!imageFile || typeof imageFile === 'string') {
    return NextResponse.json(
      { error: 'Champ « image » manquant dans le formulaire.' },
      { status: 400 }
    );
  }

  // ── Validation du type MIME ─────────────────────────────────────────────────
  if (!ACCEPTED_TYPES.has(imageFile.type)) {
    return NextResponse.json(
      {
        error: `Format non accepté : ${imageFile.type || 'inconnu'}. ` +
               'Formats supportés : JPEG, PNG, WebP, HEIC.',
      },
      { status: 415 }
    );
  }

  // ── Validation de la taille ─────────────────────────────────────────────────
  if (imageFile.size > MAX_SIZE_BYTES) {
    return NextResponse.json(
      { error: `Image trop lourde (${(imageFile.size / 1024 / 1024).toFixed(1)} Mo). Maximum : 5 Mo.` },
      { status: 413 }
    );
  }

  // ── Niveau de réflexion (paramètre facultatif) ──────────────────────────────
  const thinkingLevelParam = formData.get('thinkingLevel');
  const thinkingLevel =
    thinkingLevelParam && VALID_THINKING_LEVELS.has(thinkingLevelParam)
      ? thinkingLevelParam
      : THINKING_LEVEL; // défaut défini dans lib/identification.js

  // ── Limite d'analyses ──────────────────────────────────────────────────────
  // Après les vérifications de l'image : une photo refusée ne compte pas.
  const quota = await consumeIdentifyQuota(request, user?.id ?? null);
  if (!quota.allowed && quota.reason === 'unavailable') {
    return NextResponse.json(
      {
        code: 'quota-indisponible',
        error: 'L’identification est momentanément indisponible. Réessaie dans un instant, ou connecte-toi.',
      },
      { status: 503 }
    );
  }
  if (!quota.allowed) {
    return NextResponse.json(
      user
        ? {
            code: 'quota-compte',
            error: `Tu as atteint la limite d’analyses. Réessaie dans ${formatWait(quota.retryAfter)}.`,
            retryAfter: quota.retryAfter,
          }
        : {
            code: 'quota-visiteur',
            error: 'Crée un compte pour continuer à identifier des avions.',
            retryAfter: quota.retryAfter,
          },
      { status: 429, headers: { 'Retry-After': String(quota.retryAfter) } }
    );
  }

  // ── Appel à Gemini ──────────────────────────────────────────────────────────
  const startMs = Date.now();

  let imageBase64;
  try {
    const arrayBuffer = await imageFile.arrayBuffer();
    imageBase64 = Buffer.from(arrayBuffer).toString('base64');
  } catch {
    return NextResponse.json(
      { error: 'Impossible de lire le fichier image.' },
      { status: 400 }
    );
  }

  let result;
  try {
    result = await identifyAircraftFree(imageBase64, imageFile.type, thinkingLevel);
  } catch (err) {
    const msg = err.message ?? 'Erreur inconnue.';

    // Gemini saturé après tous les essais (détail technique déjà dans la console)
    if (err.code === SERVICE_OVERLOADED) {
      return NextResponse.json({ error: msg }, { status: 503 });
    }
    // Quota dépassé
    if (msg.includes('Quota') || msg.includes('quota')) {
      return NextResponse.json({ error: msg }, { status: 429 });
    }
    // Modèle indisponible sur le palier gratuit
    if (msg.includes('palier gratuit')) {
      return NextResponse.json({ error: msg }, { status: 503 });
    }
    // Toute autre erreur Gemini
    return NextResponse.json(
      { error: `Erreur lors de l'analyse : ${msg}` },
      { status: 502 }
    );
  }

  const gemini_ms = Date.now() - startMs;
  console.log(`/api/identifier: réponse de ${result.model_used} en ${gemini_ms} ms (${result.attempts} tentative(s))`);

  // Aucun avion visible sur la photo : pas de recherche Wikidata
  if (result.aircraft_name === UNKNOWN_ID) {
    return NextResponse.json({
      indices:       result.indices,
      aircraft_id:   UNKNOWN_ID,
      aircraft_name: 'Avion non reconnu',
      confidence:    result.confidence,
      suggestions:   [],
      fichesById:    {},
      duration_ms:   gemini_ms,
      model_used:    result.model_used,
      attempts:      result.attempts,
    });
  }

  // ── Fiche de l'avion ─────────────────────────────────────────────────────
  // 1. Catalogue Supabase (fiches relues, aucun appel à Wikidata), pour
  //    l'avion choisi par Gemini et pour ses suggestions.
  // 2. Sinon Wikidata en direct, seulement pour l'avion choisi (Wikidata
  //    bloque les appels trop nombreux) ; s'il est absent du catalogue, on
  //    l'y ajoute (verified = false) quand Gemini est assez sûr de lui.
  const names = [result.aircraft_name, ...result.suggestions];
  let catalogue = new Map();
  try {
    catalogue = await findByNames(names);
  } catch (err) {
    console.warn('/api/identifier: catalogue Supabase indisponible :', err.message);
  }

  let fiche = catalogue.get(result.aircraft_name.trim().toLowerCase()) ?? null;
  let source = fiche ? 'catalogue' : null;

  if (!fiche) {
    try {
      fiche = await fetchAircraftFiche(result.aircraft_name, result.category);
      source = fiche ? 'wikidata' : null;
    } catch (err) {
      // Wikidata injoignable : on renvoie quand même le nom donné par Gemini
      console.warn(`/api/identifier: fiche Wikidata indisponible pour « ${result.aircraft_name} » :`, err.message);
    }
  }

  if (source === 'wikidata') {
    try {
      // Déjà au catalogue sous un autre nom (ex. Gemini dit « Airbus A320neo »,
      // le catalogue connaît « Airbus A320neo family ») ?
      const known = await findByWikidataId(fiche.wikidata_id);
      if (known) {
        fiche = known;
        source = 'catalogue';
      } else if (user && result.confidence >= AUTO_ADD_MIN_CONFIDENCE) {
        // Ajout réservé aux comptes (décision d'équipe : un visiteur
        // garde la fiche Wikidata, désignée par son numéro « Q… »)
        const added = await addToCatalogue(fiche, result.aircraft_name);
        if (added) {
          fiche = added;
          source = 'ajout';
        }
      }
    } catch (err) {
      // Échec de l'ajout : on garde la fiche Wikidata (id = numéro Wikidata)
      console.warn(`/api/identifier: ajout au catalogue impossible pour ${fiche.wikidata_id} :`, err.message);
    }
  }

  // L'avion est désigné par son identifiant du catalogue (ex. b747), sinon
  // par son numéro Wikidata, sinon par le nom donné par Gemini.
  const aircraft_id = fiche?.id ?? result.aircraft_name;

  // Suggestions : identifiant du catalogue quand on le connaît, sinon le nom
  const fichesById = {};
  if (fiche) fichesById[fiche.id] = fiche;
  const suggestionIds = result.suggestions
    .filter(name => name !== result.aircraft_name)
    .map(name => {
      const known = catalogue.get(name.trim().toLowerCase());
      if (!known) return name;
      fichesById[known.id] = known;
      return known.id;
    });
  const suggestions = [...new Set([aircraft_id, ...suggestionIds])].slice(0, 3);

  const duration_ms = Date.now() - startMs;
  console.log(`/api/identifier: fiche (${source ?? 'aucune'}) en ${duration_ms - gemini_ms} ms`);

  // La clé API n'apparaît jamais dans la réponse (elle reste dans lib/identification.js)
  return NextResponse.json({
    indices:       result.indices,
    aircraft_id,
    aircraft_name: fiche?.name ?? result.aircraft_name,
    confidence:    result.confidence,
    suggestions,
    fichesById,    // { id: fiche } — vide si aucune fiche trouvée
    fiche_source:  source, // 'catalogue' | 'ajout' | 'wikidata' | null
    duration_ms,
    model_used:    result.model_used,
    attempts:      result.attempts,
  });
}
