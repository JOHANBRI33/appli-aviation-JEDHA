/**
 * lib/croisement-ciel.js — départage les candidats de Gemini avec les avions
 * réellement en vol (ou au sol) près de l'utilisateur au moment de la photo
 *
 * Utilisé par app/api/identifier/route.js. Fonction pure : aucun appel
 * réseau ici (les vols viennent de lib/adsb.js, les codes OACI de
 * lib/codes-oaci.js), ce qui permet de la tester avec de fausses réponses.
 *
 * Trois cas (décisions d'équipe du 08/12/2026) :
 *   - un candidat de Gemini correspond à un avion proche (même fiche du
 *     catalogue, reliée par le code OACI) et Gemini lui donnait au moins
 *     MIN_CONFIDENCE_TO_BOOST → sa confiance monte de CONFIDENCE_BOOST
 *     (plafond MAX_BOOSTED_CONFIDENCE) et il passe en tête : « confirmation » ;
 *   - Gemini n'a reconnu qu'une catégorie (avion trop loin) → les avions
 *     proches, du plus près au plus loin, deviennent les candidats :
 *     « proposition » (toujours « Je ne suis pas sûr » : confiance null) ;
 *   - sinon → résultat de Gemini inchangé.
 *
 * Les avions proposés par le ciel comptent comme des candidats : ils entrent
 * dans proposed_aircraft_ids, donc même règle de points (lib/points.js).
 * Cette liste est limitée à 3 identifiants par la base (migration 011) :
 * la liste des candidats n'en contient jamais plus de MAX_CATALOGUE_IDS.
 */

import { isCatalogueId } from './niveaux-identification.js'

// ── Réglages ─────────────────────────────────────────────────────────────────
export const SKY_RADIUS_KM = 30;            // avions retenus autour de l'utilisateur
export const SKY_TIMEOUT_MS = 3_000;        // adsb.lol plus lent : on continue sans croisement
export const CONFIDENCE_BOOST = 20;         // points de confiance ajoutés (échelle 0–100)
export const MAX_BOOSTED_CONFIDENCE = 95;   // plafond après la hausse
export const MIN_CONFIDENCE_TO_BOOST = 30;  // en dessous, le ciel ne confirme pas
export const MAX_SKY_PROPOSALS = 3;         // avions proposés au niveau « catégorie »
const MAX_CATALOGUE_IDS = 3;                // contrainte de captures.proposed_aircraft_ids

// Préfixe OACI de l'indicatif (« AFR » dans « AFR12AB ») → compagnie.
// Liste courte, écrite à la main : compagnies fréquentes en France. Préfixe
// inconnu → la compagnie n'est pas affichée.
const AIRLINES = {
  AFR: 'Air France', HOP: 'Air France Hop', TVF: 'Transavia', EZY: 'easyJet',
  EJU: 'easyJet Europe', EZS: 'easyJet Switzerland', RYR: 'Ryanair', RUK: 'Ryanair UK',
  VLG: 'Vueling', IBE: 'Iberia', IBS: 'Iberia Express', BAW: 'British Airways',
  DLH: 'Lufthansa', KLM: 'KLM', SWR: 'Swiss', AEA: 'Air Europa', TAP: 'TAP Air Portugal',
  VOE: 'Volotea', BEE: 'Flybe', AUA: 'Austrian', SAS: 'SAS', AZA: 'ITA Airways',
  ITY: 'ITA Airways', CFG: 'Condor', TRA: 'Transavia', TUI: 'TUI', TOM: 'TUI',
  EIN: 'Aer Lingus', UAE: 'Emirates', QTR: 'Qatar Airways', THY: 'Turkish Airlines',
  RAM: 'Royal Air Maroc', DAH: 'Air Algérie', TAR: 'Tunisair', FDX: 'FedEx', UPS: 'UPS',
  DHK: 'DHL', BCS: 'DHL', CTM: 'Armée de l’air (COTAM)', FAF: 'Armée de l’air',
}

/** Distance à vol d'oiseau entre deux points, en km (formule de haversine). */
export function distanceKm(a, b) {
  const rad = deg => (deg * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** Compagnie d'après l'indicatif (« AFR12AB » → « Air France »), ou null. */
export function airlineFor(callsign) {
  const prefix = /^([A-Z]{3})\d/.exec(callsign ?? '')?.[1]
  return prefix ? AIRLINES[prefix] ?? null : null
}

/**
 * Avions proches reliés au catalogue, du plus près au plus loin.
 * @param {Array<{ callsign, icaoType, lat, lon, onGround }>} flights avions d'adsb.lol (lib/adsb.js)
 * @param {Record<string, { id, name, typeName }>} codes  code OACI → avion (lib/codes-oaci.js)
 * @param {{ lat: number, lon: number }} position position arrondie de l'utilisateur
 */
export function nearbyCatalogueFlights(flights, codes, position) {
  const nearby = []
  for (const flight of flights ?? []) {
    const aircraft = flight.icaoType ? codes?.[flight.icaoType] : null
    if (!aircraft) continue
    const km = distanceKm(position, flight)
    if (km > SKY_RADIUS_KM) continue
    nearby.push({
      aircraft_id: aircraft.id,
      nom: aircraft.name,
      callsign: flight.callsign ?? null,
      compagnie: airlineFor(flight.callsign),
      type: aircraft.typeName ?? aircraft.name,   // vrai type (« Airbus A319 ») si la fiche est celle de la famille
      distance_km: Math.max(1, Math.round(km)),  // jamais « 0 km » : la position est arrondie à ~1 km
      au_sol: flight.onGround === true,
    })
  }
  return nearby.sort((a, b) => a.distance_km - b.distance_km)
}

/**
 * Croise le résultat de Gemini (candidats déjà rattachés au catalogue) avec
 * les avions proches.
 * @param {{ niveau: string | null, candidats: Array<{ nom, confiance, aircraft_id }> }} result
 * @param {ReturnType<typeof nearbyCatalogueFlights>} nearby
 * @returns {{ candidats: Array<object>, ciel: null | { mode: 'confirmation' | 'proposition', vol?: object } }}
 */
export function crossWithSky(result, nearby) {
  const candidats = result.candidats ?? []
  if (!nearby?.length || candidats.length === 0) return { candidats, ciel: null }

  // 1. Confirmation : le candidat le plus probable de Gemini qui vole à côté
  const index = candidats.findIndex(c =>
    c.aircraft_id && c.confiance >= MIN_CONFIDENCE_TO_BOOST && nearby.some(f => f.aircraft_id === c.aircraft_id),
  )
  if (index >= 0 && result.niveau !== 'categorie') {
    const confirmed = candidats[index]
    const vol = nearby.find(f => f.aircraft_id === confirmed.aircraft_id) // le plus proche
    const boosted = {
      ...confirmed,
      // Hausse plafonnée, mais jamais une baisse (100 % reste 100 %)
      confiance: Math.max(confirmed.confiance, Math.min(MAX_BOOSTED_CONFIDENCE, confirmed.confiance + CONFIDENCE_BOOST)),
      confiance_gemini: confirmed.confiance,
      vol,
    }
    const others = candidats.filter((_, i) => i !== index)
    return { candidats: limitCatalogueIds([boosted, ...others]), ciel: { mode: 'confirmation', vol } }
  }

  // 2. Proposition : niveau « catégorie », jusqu'à 3 avions proches (fiches distinctes)
  if (result.niveau === 'categorie') {
    const proposals = []
    for (const vol of nearby) {
      if (proposals.length >= MAX_SKY_PROPOSALS) break
      if (proposals.some(p => p.aircraft_id === vol.aircraft_id)) continue
      proposals.push({ nom: vol.nom, confiance: null, aircraft_id: vol.aircraft_id, source: 'ciel', vol })
    }
    const ids = new Set(proposals.map(p => p.aircraft_id))
    const rest = candidats.filter(c => !c.aircraft_id || !ids.has(c.aircraft_id))
    return { candidats: limitCatalogueIds([...proposals, ...rest]), ciel: { mode: 'proposition' } }
  }

  // 3. Aucune correspondance : résultat inchangé
  return { candidats, ciel: null }
}

/**
 * Garde au plus MAX_CATALOGUE_IDS fiches distinctes du catalogue, dans
 * l'ordre : un candidat au-delà est retiré (il ne pourrait pas rapporter de
 * points, la liste enregistrée étant limitée à 3). Les candidats hors du
 * catalogue restent.
 */
function limitCatalogueIds(candidats) {
  const ids = new Set()
  return candidats.filter(c => {
    if (!isCatalogueId(c.aircraft_id)) return true   // numéro Wikidata « Q… » ou aucune fiche
    if (ids.has(c.aircraft_id)) return false
    if (ids.size >= MAX_CATALOGUE_IDS) return false
    ids.add(c.aircraft_id)
    return true
  })
}
