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
 *   - sans clé : 500 requêtes par jour et par adresse IP ; au-delà, 429 avec
 *     Retry-After. Clé facultative dans ADSB_LOL_API_KEY (en-tête x-api-key).
 *   - données sous licence ODbL 1.0 : la source « adsb.lol » doit être citée
 *     sur la carte.
 *
 * Pour ménager le quota :
 *   - la position est arrondie à une zone d'environ 5 km (ZONE_DEG) : tous
 *     les utilisateurs d'une même zone partagent la même réponse ;
 *   - chaque zone est gardée en mémoire 30 s (CACHE_MS) ;
 *   - après un 429, plus aucun appel avant l'heure indiquée par Retry-After.
 * Le cache est en mémoire du serveur : il repart de zéro à chaque démarrage
 * (et chaque instance Vercel a le sien), ce qui suffit pour le MVP.
 */

import 'server-only';

const API_URL = 'https://api.adsb.lol/v2/point';
const RADIUS_NM = 27;            // ≈ 50 km
export const RADIUS_KM = 50;
const ZONE_DEG = 0.05;           // taille d'une zone (≈ 5,5 km nord-sud)
const CACHE_MS = 30_000;         // durée de vie d'une zone en cache
const TIMEOUT_MS = 8_000;        // adsb.lol ne répond pas → message d'erreur
const MAX_ZONES = 200;           // cache borné (zones expirées supprimées)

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

// Zone → { expires, data } ; zone → promesse en cours (un seul appel à la fois)
const cache = new Map();
const pending = new Map();
// Après un 429 : pas de nouvel appel avant cette heure (ms)
let blockedUntil = 0;

/** Arrondit au centre de la zone : la position exacte ne sort jamais du serveur. */
function toZone(value) {
  return Math.round(value / ZONE_DEG) * ZONE_DEG;
}

/**
 * Avions en vol à environ 50 km du point donné.
 * @returns {Promise<{ now: number, center: { lat: number, lon: number },
 *   radiusKm: number, aircraft: Array<object> }>}
 * @throws {FlightsError} adsb.lol indisponible, quota atteint…
 */
export async function getFlightsAround(lat, lon) {
  const center = { lat: Number(toZone(lat).toFixed(2)), lon: Number(toZone(lon).toFixed(2)) };
  const key = `${center.lat},${center.lon}`;

  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.data;

  // Plusieurs utilisateurs de la même zone en même temps : un seul appel
  if (pending.has(key)) return pending.get(key);

  const request = fetchZone(center)
    .then(data => {
      purgeExpired();
      cache.set(key, { expires: Date.now() + CACHE_MS, data });
      return data;
    })
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

function purgeExpired() {
  const now = Date.now();
  for (const [key, entry] of cache) {
    if (entry.expires <= now) cache.delete(key);
  }
  // Encore trop de zones : on retire les plus anciennes
  while (cache.size >= MAX_ZONES) cache.delete(cache.keys().next().value);
}

async function fetchZone(center) {
  const waitS = Math.ceil((blockedUntil - Date.now()) / 1000);
  if (waitS > 0) throw quotaError(waitS);

  const headers = { 'User-Agent': 'FlightHunter (projet etudiant Jedha)' };
  if (process.env.ADSB_LOL_API_KEY) headers['x-api-key'] = process.env.ADSB_LOL_API_KEY;

  let response;
  try {
    response = await fetch(`${API_URL}/${center.lat}/${center.lon}/${RADIUS_NM}`, {
      headers,
      cache: 'no-store', // notre propre cache de 30 s s'en occupe
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new FlightsError('Le service des vols en direct ne répond pas. Réessaie dans un instant.', 504);
  }

  if (response.status === 429) {
    // Retry-After : en secondes ; à défaut, on attend 5 minutes
    const retryAfter = Number(response.headers.get('retry-after')) || 300;
    blockedUntil = Date.now() + retryAfter * 1000;
    throw quotaError(retryAfter);
  }
  if (!response.ok) {
    throw new FlightsError('Le service des vols en direct est indisponible pour le moment.', 502);
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw new FlightsError('Le service des vols en direct a renvoyé une réponse illisible.', 502);
  }

  return {
    now: typeof body.now === 'number' ? body.now : Date.now(), // heure des données (ms)
    center,
    radiusKm: RADIUS_KM,
    aircraft: (body.ac ?? []).map(toAircraft).filter(Boolean),
  };
}

function quotaError(retryAfter) {
  return new FlightsError(
    'Trop de demandes au service des vols en direct. La carte reprendra toute seule un peu plus tard.',
    429,
    retryAfter
  );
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
