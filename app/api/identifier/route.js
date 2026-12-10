/**
 * app/api/identifier/route.js
 *
 * Route serveur : reçoit une image, Gemini identifie librement l'avion
 * (sans catalogue imposé) et dit jusqu'où la photo lui permet d'aller
 * (niveau : categorie, famille, modele, appareil), avec 1 à 3 candidats.
 * Chaque candidat est rattaché à la table Supabase « aircraft » ; le premier,
 * s'il n'y est pas, est cherché sur Wikidata + Commons et ajouté au
 * catalogue (verified = false) si Gemini est assez sûr de lui.
 *
 * Réponse : { niveau, categorie, indices[], immatriculation,
 *             candidats: [{ nom, confiance (0–100), aircraft_id }], fichesById, … }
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
 *
 * CROISEMENT AVEC LE CIEL EN DIRECT (lib/croisement-ciel.js)
 * Champs facultatifs lat et lon : position de l'utilisateur, envoyée par
 * /photo seulement pour une photo qui vient d'être prise. Arrondie ici à
 * 0,01° (~1 km), jamais enregistrée, jamais écrite dans les journaux.
 * Les avions proches (lib/adsb.js) sont demandés EN MÊME TEMPS que Gemini,
 * avec SKY_TIMEOUT_MS au plus : trop lent, quota (429) ou panne → résultat
 * sans croisement, sans message d'erreur. Ouvert aux visiteurs.
 * Réponse en plus : ciel (null, ou { mode: 'confirmation', vol } ou
 * { mode: 'proposition' }) et premier_gemini (1er candidat de Gemini AVANT
 * le croisement : c'est lui qu'on enregistre dans captures.proposed_name et
 * captures.confidence).
 */

import { NextResponse } from 'next/server';
import { identifyAircraftFree, THINKING_LEVEL, SERVICE_OVERLOADED } from '@/lib/identification';
import { fetchAircraftFiche } from '@/lib/wikidata';
import { addToCatalogue, findByNames, findByWikidataId } from '@/lib/catalogue';
import { getCurrentUser } from '@/lib/auth';
import { consumeIdentifyQuota, formatWait } from '@/lib/quota';
// Confiance minimale (0–100) pour ajouter au catalogue un avion qui n'y est
// pas : même seuil que l'écran photo, en dessous duquel l'utilisateur
// choisit parmi les candidats.
import { CONFIDENCE_THRESHOLD } from '@/lib/niveaux-identification';
import { getFlightsAround } from '@/lib/adsb';
import { getIcaoTypeMap } from '@/lib/codes-oaci';
import { SKY_TIMEOUT_MS, crossWithSky, nearbyCatalogueFlights } from '@/lib/croisement-ciel';

// Position arrondie à 0,01° (~1 km) dès la réception
const POSITION_STEP_DEG = 0.01;

/** lat et lon du formulaire, arrondies, ou null (absentes ou invalides). */
function readPosition(formData) {
  const lat = Number(formData.get('lat'));
  const lon = Number(formData.get('lon'));
  if (!formData.get('lat') || !formData.get('lon')) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const round = value => Number((Math.round(value / POSITION_STEP_DEG) * POSITION_STEP_DEG).toFixed(2));
  return { lat: round(lat), lon: round(lon) };
}

/**
 * Avions proches reliés au catalogue, ou null si adsb.lol ne répond pas à
 * temps (SKY_TIMEOUT_MS), refuse (quota) ou tombe en panne. Ne lève jamais
 * d'erreur. La position n'apparaît jamais dans les journaux.
 */
async function fetchNearbyFlights(position) {
  let timer;
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve('timeout'), SKY_TIMEOUT_MS); });
  try {
    const answer = await Promise.race([
      Promise.all([getFlightsAround(position.lat, position.lon), getIcaoTypeMap()]),
      timeout,
    ]);
    if (answer === 'timeout') {
      console.log(`/api/identifier: ciel en direct trop lent (> ${SKY_TIMEOUT_MS} ms), identification sans croisement`);
      return null;
    }
    const [flights, codes] = answer;
    return nearbyCatalogueFlights(flights.aircraft, codes, position);
  } catch (err) {
    console.log(`/api/identifier: ciel en direct indisponible (${err?.status ?? err?.name ?? 'erreur'}), identification sans croisement`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Types MIME acceptés (le navigateur peut envoyer du HEIC mais ne peut pas
// toujours l'afficher — la validation côté serveur reste nécessaire)
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 Mo
const VALID_THINKING_LEVELS = new Set(['minimal', 'low', 'medium', 'high']);

export async function POST(request) {
  // Connexion obligatoire pour identifier un avion (décision d'équipe du
  // 10/12/2026). La route vérifie elle-même la session, sans compter sur
  // proxy.js.
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { code: 'connexion', error: 'Connecte-toi pour identifier un avion.' },
      { status: 401 }
    );
  }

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

  // Position (facultative) : arrondie tout de suite, jamais gardée
  const position = readPosition(formData);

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

  // Avions proches demandés en même temps que Gemini (pas après) : l'attente
  // ne s'allonge pas. fetchNearbyFlights ne lève jamais d'erreur.
  const skyPromise = position ? fetchNearbyFlights(position) : Promise.resolve(null);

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

  const common = {
    niveau:          result.niveau,
    categorie:       result.categorie,
    indices:         result.indices,
    immatriculation: result.immatriculation,
    duration_ms:     gemini_ms,
    model_used:      result.model_used,
    attempts:        result.attempts,
  };

  // Aucun aéronef visible, ou réponse de Gemini illisible : pas de recherche
  // de fiche. L'écran propose de chercher l'avion dans le catalogue.
  const [first] = result.candidats;
  if (!first) {
    return NextResponse.json({ ...common, candidats: [], fichesById: {}, fiche_source: null, ciel: null, premier_gemini: null, invalid: result.invalid });
  }

  // ── Fiches des candidats ─────────────────────────────────────────────────
  // 1. Catalogue Supabase (fiches relues, aucun appel à Wikidata), pour
  //    tous les candidats, en une seule requête.
  // 2. Sinon Wikidata en direct, seulement pour le premier candidat
  //    (Wikidata bloque les appels trop nombreux), et jamais quand Gemini
  //    n'a reconnu qu'une catégorie ; s'il est absent du catalogue, on l'y
  //    ajoute (verified = false) quand Gemini est assez sûr de lui.
  let catalogue = new Map();
  try {
    catalogue = await findByNames(result.candidats.map(c => c.nom));
  } catch (err) {
    console.warn('/api/identifier: catalogue Supabase indisponible :', err.message);
  }
  const inCatalogue = name => catalogue.get(name.trim().toLowerCase()) ?? null;

  let fiche = inCatalogue(first.nom);
  let source = fiche ? 'catalogue' : null;

  if (!fiche && result.niveau !== 'categorie') {
    try {
      fiche = await fetchAircraftFiche(first.nom, result.categorie);
      source = fiche ? 'wikidata' : null;
    } catch (err) {
      // Wikidata injoignable : on renvoie quand même le nom donné par Gemini
      console.warn(`/api/identifier: fiche Wikidata indisponible pour « ${first.nom} » :`, err.message);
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
      } else if (user && first.confiance >= CONFIDENCE_THRESHOLD) {
        // Ajout réservé aux comptes (décision d'équipe : un visiteur
        // garde la fiche Wikidata, désignée par son numéro « Q… »)
        const added = await addToCatalogue(fiche, first.nom);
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

  // Chaque candidat est rattaché à sa fiche : identifiant du catalogue
  // (ex. b747), numéro Wikidata pour le premier s'il n'a pas été ajouté,
  // sinon null (seul le nom donné par Gemini est connu). Deux noms qui
  // mènent au même avion (« Airbus A320 », « Airbus A320 family ») n'en
  // font qu'un : on garde le plus probable.
  const fichesById = {};
  const usedIds = new Set();
  const candidats = [];
  result.candidats.forEach((candidat, index) => {
    const found = index === 0 ? fiche : inCatalogue(candidat.nom);
    if (found && usedIds.has(found.id)) return;
    if (found) {
      usedIds.add(found.id);
      fichesById[found.id] = found;
    }
    candidats.push({ nom: candidat.nom, confiance: candidat.confiance, aircraft_id: found?.id ?? null });
  });

  // ── Croisement avec le ciel en direct ──────────────────────────────────────
  const premier_gemini = candidats[0] ?? null;
  const nearby = await skyPromise;
  const crossed = nearby ? crossWithSky({ niveau: result.niveau, candidats }, nearby) : { candidats, ciel: null };
  if (nearby) {
    console.log(`/api/identifier: ciel en direct, ${crossed.ciel?.mode ?? 'aucune correspondance'} (${nearby.length} avion(s) proche(s) du catalogue)`);
  }

  const duration_ms = Date.now() - startMs;
  console.log(`/api/identifier: fiche (${source ?? 'aucune'}) en ${duration_ms - gemini_ms} ms`);

  // La clé API n'apparaît jamais dans la réponse (elle reste dans lib/identification.js)
  return NextResponse.json({
    ...common,
    candidats:     crossed.candidats, // [{ nom, confiance (0–100, null si proposé par le ciel), aircraft_id, source?, vol? }], du plus probable au moins probable
    ciel:          crossed.ciel,      // null si pas de croisement
    premier_gemini,                   // 1er candidat de Gemini avant le croisement
    fichesById,    // { id: fiche } — vide si aucune fiche trouvée
    fiche_source:  source, // 'catalogue' | 'ajout' | 'wikidata' | null
    duration_ms,
    invalid:       false,
  });
}
