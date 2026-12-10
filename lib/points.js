/**
 * lib/points.js
 *
 * Barème de la rareté d'un avion (colonne `rarity`, de 1 à 5) : nom du niveau,
 * points gagnés et badge ailé. Source : composants « Étiquette rareté » et
 * « Badge rareté » du Figma « Écrans MVP ».
 *
 * Chaque avion porte le badge de son niveau (fichier public/badges/<slug>.svg,
 * affiché par components/RarityBadge.js).
 *
 * Utilisable côté navigateur et côté serveur (aucune clé, aucun appel réseau).
 */

export const RARITY_LEVELS = {
  1: { label: 'Bronze',     slug: 'bronze',     points: 10 },
  2: { label: 'Argent',     slug: 'argent',     points: 25 },
  3: { label: 'Or',         slug: 'or',         points: 50 },
  4: { label: 'Platine',    slug: 'platine',    points: 100 },
  5: { label: 'Légendaire', slug: 'legendaire', points: 200 },
};

/** Points gagnés pour un avion de cette rareté (0 si la rareté est inconnue). */
export function pointsForRarity(rarity) {
  return RARITY_LEVELS[rarity]?.points ?? 0;
}

/**
 * Un avion vu en vrai rapporte-t-il ses points ? Oui s'il fait partie des
 * candidats proposés par Gemini (captures.proposed_aircraft_ids) ; non s'il
 * a été choisi par la recherche dans le catalogue (décision d'équipe du
 * 07/12/2026). Captures d'avant la migration 011 (liste absente) : oui.
 * Liste présente mais avion absent, liste vide comprise : non.
 * Décide aussi des badges : un avion à 0 point ne donne pas de badge
 * (Hangar, accueil).
 *
 * RÈGLE À GARDER IDENTIQUE dans la vue hangar (colonne earns_points,
 * supabase/migrations/016_photos.sql), d'où get_leaderboard() tire les points,
 * et dans la vue chatbot.user_hangar (même migration, bloc 7b).
 *
 * @param {{ aircraft_id: string, earns_points?: boolean,
 *   proposed_aircraft_ids?: string[] | null }} capture
 */
export function earnsPoints(capture) {
  // Avion lu dans la vue hangar (migration 016) : la base a déjà décidé
  if (typeof capture?.earns_points === 'boolean') return capture.earns_points;
  const proposed = capture?.proposed_aircraft_ids;
  return !Array.isArray(proposed) || proposed.includes(capture.aircraft_id);
}

/** Points rapportés par une capture « vu en vrai » d'un avion de cette rareté. */
export function capturePoints(capture, rarity) {
  return earnsPoints(capture) ? pointsForRarity(rarity) : 0;
}
