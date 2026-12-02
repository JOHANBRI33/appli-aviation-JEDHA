/**
 * lib/adsb.js — avions en vol autour d'un point, via l'API publique adsb.lol
 *
 * Serveur uniquement (appelé par app/api/ciel/route.js). Le navigateur ne
 * contacte jamais adsb.lol : la position de l'utilisateur ne part que vers
 * notre route, qui l'arrondit avant de la transmettre.
 *
 * API : GET https://api.adsb.lol/v2/point/{lat}/{lon}/{rayon}
 *   - rayon en milles nautiques (27 NM ≈ 50 km) ;
 *   - réponse { ac, msg, now, total, ctime, ptime } ; pour chaque avion de ac :
 *     hex, flight (indicatif, avec des espaces), t (code de type OACI, parfois
 *     absent), desc, alt_baro (pieds, ou "ground" au sol), gs (vitesse sol en
 *     nœuds), track (cap en degrés), lat, lon ;
 *   - sans clé : 500 requêtes par jour et par adresse IP, remises à zéro à
 *     00:00 UTC ; au-delà, 429 avec Retry-After. Clé facultative dans
 *     ADSB_LOL_API_KEY, envoyée dans l'en-tête x-api-key ;
 *   - données sous licence ODbL 1.0 : la source « adsb.lol » doit être citée
 *     sur la carte.
 *
 * Pour ménager le quota :
 *   - la position est arrondie à une zone d'environ 5 km (ZONE_DEG) : tous
 *     les utilisateurs d'une même zone partagent la même réponse ;
 *   - la réponse de chaque zone est gardée 30 s dans le cache PARTAGÉ de
 *     Next ('use cache: remote'). Sur Vercel, c'est le cache de la plateforme,
 *     commun à toutes les instances ; en local, il est en mémoire.
 *     ('use cache' tout court, utilisé pour le catalogue, est en mémoire de
 *     chaque instance : sur Vercel, il serait presque toujours vide.)
 *   - une erreur est aussi gardée en cache, pour ne pas relancer adsb.lol à
 *     chaque visite : 30 s pour une panne, 10 min pour un accès refusé (401)
 *     ou bloqué (403), jusqu'à Retry-After pour un 429 ;
 *   - clé refusée (401) : nouvel essai immédiat sans clé, et la clé n'est
 *     plus envoyée pendant 1 h (une mauvaise clé ne bloque jamais la carte) ;
 *   - après un 429, l'instance qui l'a reçu n'appelle plus adsb.lol, quelle
 *     que soit la zone, jusqu'à Retry-After (le quota est global, pas par zone).
 */

import 'server-only';
import { cacheLife } from 'next/cache';

const API_URL = 'https://api.adsb.lol/v2/point';
const RADIUS_NM = 27;            // ≈ 50 km
export const RADIUS_KM = 50;
const ZONE_DEG = 0.05;           // taille d'une zone (≈ 5,5 km nord-sud)
const CACHE_S = 30;              // durée de vie d'une zone en cache
const TIMEOUT_MS = 10_000;       // adsb.lol ne répond pas → message d'erreur (réponses de 7,5 s vues)
const DEFAULT_RETRY_S = 300;     // 429 sans Retry-After : 5 minutes
const DENIED_CACHE_S = 600;      // accès refusé (401) ou bloqué (403) : 10 minutes
const KEY_PAUSE_MS = 60 * 60 * 1000; // clé refusée : ignorée pendant 1 h

const FEET_TO_M = 0.3048;
const KNOTS_TO_KMH = 1.852;

/** Erreur à montrer telle quelle à l'utilisateur, avec le code HTTP de la route. */
export class FlightsError extends Error {
  constructor(message, status, retryAfter = null) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter; // secondes, pour un 429
  }
}

// Un message par cas, affiché tel quel sur la carte
const MESSAGES = {
  // 401, même sans clé : notre accès est refusé (problème de configuration)
  refused: 'L’accès au service des vols en direct est refusé. L’équipe doit vérifier la configuration.',
  // 403 : adsb.lol bloque nos appels
  blocked: 'Le service des vols en direct bloque notre accès pour le moment. Réessaie plus tard.',
  // 429 : quota dépassé
  quota:   'Trop de demandes au service des vols en direct. La carte reprendra toute seule un peu plus tard.',
  // 5xx, réponse illisible, pas de réponse
  outage:  'Le service des vols en direct ne répond pas ou est en panne. Réessaie dans un instant.',
};

// Pause de cette instance après un 429 (heure de fin, en ms). Garde en
// mémoire : le cache partagé ne connaît que la zone qui a reçu le 429.
let blockedUntil = 0;

// Clé refusée (401) : on ne l'envoie plus avant cette heure (ms), pour ne
// pas payer un aller-retour inutile à chaque appel. Mémoire de l'instance.
let keyPausedUntil = 0;

/** Arrondit au centre de la zone : la position exacte ne sort jamais du serveur. */
function toZone(value) {
  return Number((Math.round(value / ZONE_DEG) * ZONE_DEG).toFixed(2));
}

/**
 * Avions en vol à environ 50 km du point donné.
 * @returns {Promise<{ now: number, center: { lat: number, lon: number },
 *   radiusKm: number, aircraft: Array<object> }>}
 * @throws {FlightsError} adsb.lol indisponible, quota atteint…
 */
export async function getFlightsAround(lat, lon) {
  const waitS = Math.ceil((blockedUntil - Date.now()) / 1000);
  if (waitS > 0) throw new FlightsError(MESSAGES.quota, 429, waitS);

  const result = await fetchZone(toZone(lat), toZone(lon));
  if (result.ok) return result.data;

  // Erreur (peut-être lue dans le cache) : temps d'attente restant
  if (result.status === 429) {
    blockedUntil = Math.max(blockedUntil, result.until);
    const retryAfter = Math.max(1, Math.ceil((result.until - Date.now()) / 1000));
    throw new FlightsError(MESSAGES.quota, 429, retryAfter);
  }
  throw new FlightsError(MESSAGES[result.reason] ?? MESSAGES.outage, result.status);
}

/**
 * Appel à adsb.lol pour une zone, gardé dans le cache partagé. Ne lève jamais
 * d'erreur : renvoie { ok: true, data } ou { ok: false, … }, pour que les
 * erreurs soient elles aussi gardées en cache (cacheLife adapté au résultat).
 */
async function fetchZone(lat, lon) {
  'use cache: remote';

  const useKey = Boolean(process.env.ADSB_LOL_API_KEY) && Date.now() >= keyPausedUntil;

  let response = await callAdsb(lat, lon, useKey);
  if (!response) return failure(504, 'outage');

  // Clé refusée : nouvel essai sans clé (500 requêtes par jour et par IP),
  // et la clé n'est plus envoyée pendant 1 h. Une mauvaise clé ne doit
  // jamais bloquer la carte.
  if (response.status === 401 && useKey) {
    keyPausedUntil = Date.now() + KEY_PAUSE_MS;
    console.warn('[adsb] clé ADSB_LOL_API_KEY refusée (401) : nouvel essai sans clé, clé ignorée pendant 1 h. Vérifier la clé.');
    response = await callAdsb(lat, lon, false);
    if (!response) return failure(504, 'outage');
  }

  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('retry-after')) || DEFAULT_RETRY_S;
    // Gardé jusqu'à la fin de la pause demandée par adsb.lol
    cacheLife({ stale: CACHE_S, revalidate: retryAfter, expire: retryAfter });
    return { ok: false, status: 429, until: Date.now() + retryAfter * 1000 };
  }
  // Refusé même sans clé, ou bloqué : inutile de réessayer toutes les 30 s.
  // Code 502 pour notre route (le 401 de la route veut dire « pas connecté »).
  if (response.status === 401) return failure(502, 'refused', DENIED_CACHE_S);
  if (response.status === 403) return failure(502, 'blocked', DENIED_CACHE_S);
  if (!response.ok) return failure(502, 'outage');

  let body;
  try {
    body = await response.json();
  } catch {
    console.warn('[adsb] réponse illisible d\'adsb.lol (JSON invalide)');
    return failure(502, 'outage');
  }

  // Réponse gardée 30 s ; ensuite, la suivante est préparée en arrière-plan
  cacheLife({ stale: CACHE_S, revalidate: CACHE_S, expire: CACHE_S * 2 });
  return {
    ok: true,
    data: {
      now: typeof body.now === 'number' ? body.now : Date.now(), // heure des données (ms)
      center: { lat, lon },
      radiusKm: RADIUS_KM,
      aircraft: (body.ac ?? []).map(toAircraft).filter(Boolean),
    },
  };
}

/**
 * Un appel à adsb.lol, avec ou sans la clé. Renvoie la réponse, ou null si
 * adsb.lol n'a pas répondu (délai dépassé, réseau). Une réponse en erreur
 * est notée dans la console serveur.
 */
async function callAdsb(lat, lon, withKey) {
  const headers = { 'User-Agent': 'FlightHunter (projet etudiant Jedha)' };
  if (withKey) headers['x-api-key'] = process.env.ADSB_LOL_API_KEY;

  let response;
  try {
    response = await fetch(`${API_URL}/${lat}/${lon}/${RADIUS_NM}`, {
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // Jamais la position de l'utilisateur ni la clé dans les journaux
    console.warn(`[adsb] pas de réponse d'adsb.lol : ${error.name} (${error.message})`);
    return null;
  }

  if (!response.ok) await logFailedResponse(response, withKey);
  return response;
}

// En-têtes utiles au diagnostic d'une réponse en erreur
const LOGGED_HEADERS = /^(server|cf-ray|retry-after|x-ratelimit-.*)$/i;

/**
 * Écrit dans la console serveur le code HTTP, les en-têtes utiles et le
 * début du corps d'une réponse en erreur. Jamais la clé : elle n'est pas
 * dans la réponse, et on la masque quand même si le corps la recopiait.
 * Jamais la position de l'utilisateur (l'adresse appelée n'est pas écrite).
 */
async function logFailedResponse(response, withKey) {
  const headers = [...response.headers]
    .filter(([name]) => LOGGED_HEADERS.test(name))
    .map(([name, value]) => `${name}=${value}`)
    .join(' ');

  let body = '';
  try {
    body = (await response.clone().text()).slice(0, 200).replace(/\s+/g, ' ').trim();
  } catch {
    body = '(corps illisible)';
  }
  const key = process.env.ADSB_LOL_API_KEY;
  if (key) body = body.split(key).join('***');

  console.warn(
    `[adsb] réponse ${response.status} d'adsb.lol (${withKey ? 'avec' : 'sans'} clé)`
    + ` · en-têtes : ${headers || 'aucun'} · corps : ${body || '(vide)'}`
  );
}

/**
 * Erreur d'adsb.lol, gardée en cache `seconds` secondes : 30 s pour une
 * panne (comme une réponse normale), 10 min pour un accès refusé ou bloqué.
 */
function failure(status, reason, seconds = CACHE_S) {
  cacheLife({ stale: CACHE_S, revalidate: seconds, expire: seconds });
  return { ok: false, status, reason };
}

/**
 * Un avion d'adsb.lol → les seuls champs utiles à la carte, en unités
 * métriques. null si sa position est inconnue (impossible à placer).
 */
function toAircraft(ac) {
  if (typeof ac.lat !== 'number' || typeof ac.lon !== 'number') return null;

  const onGround = ac.alt_baro === 'ground';
  const altitudeFt = typeof ac.alt_baro === 'number' ? ac.alt_baro : ac.alt_geom;

  return {
    hex:       ac.hex,                                   // identifiant unique du transpondeur
    callsign:  ac.flight?.trim() || null,                // ex. « AFR73HD »
    icaoType:  ac.t?.trim().toUpperCase() || null,       // ex. « A321 »
    description: ac.desc ?? null,
    lat:       ac.lat,
    lon:       ac.lon,
    track:     typeof ac.track === 'number' ? ac.track : null,
    onGround,
    altitudeM: !onGround && typeof altitudeFt === 'number' ? Math.round(altitudeFt * FEET_TO_M) : null,
    speedKmh:  typeof ac.gs === 'number' ? Math.round(ac.gs * KNOTS_TO_KMH) : null,
  };
}
