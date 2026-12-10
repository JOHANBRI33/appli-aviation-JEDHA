/**
 * lib/distance.js — distance à vol d'oiseau entre deux points (navigateur et serveur)
 *
 * Utilisé par l'onglet Musées du Calendrier et la carte du Ciel pour
 * afficher « À 8 km » et trier les musées du plus proche au plus loin.
 */

const EARTH_RADIUS_KM = 6371;
const toRad = degrees => (degrees * Math.PI) / 180;

/**
 * Distance en km entre a et b (formule de haversine), objets { lat, lon }.
 * @returns {number}
 */
export function distanceKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** « 800 m », « 8 km », « 130 km » (à vol d'oiseau). */
export function formatKm(km) {
  if (km < 1) return `${Math.max(100, Math.round(km * 10) * 100)} m`;
  return `${Math.round(km).toLocaleString('fr-FR')} km`;
}
