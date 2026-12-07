/**
 * lib/niveaux-identification.js — lecture d'un résultat de reconnaissance
 *
 * Partagé par le serveur (app/api/identifier) et le navigateur (app/photo) :
 * aucune clé, aucun appel réseau.
 *
 * Gemini renvoie (lib/identification.js) :
 *   { niveau, categorie, candidats: [{ nom, confiance }], indices, immatriculation }
 * - niveau : jusqu'où la photo permet d'aller
 *     categorie → seulement le type d'appareil (« avion de ligne ») ;
 *     famille   → la famille (« Airbus A320 », sans savoir A319 ou A321) ;
 *     modele    → le modèle exact (« Airbus A321neo ») ;
 *     appareil  → un appareil précis (immatriculation lisible) ;
 * - confiance : de 0 à 100. La colonne captures.confidence est en 0–1 :
 *   on passe de l'une à l'autre UNIQUEMENT avec percentToRatio().
 */

// Seuil sur l'échelle 0–100 : en dessous, « Je ne suis pas sûr » et les
// candidats ; au-dessus, un seul modèle. Sert aussi à l'ajout automatique
// au catalogue (app/api/identifier).
export const CONFIDENCE_THRESHOLD = 70;

export const LEVELS = ['categorie', 'famille', 'modele', 'appareil'];

// Valeurs de la colonne aircraft.category
export const CATEGORIES = ['ligne', 'militaire', 'collection', 'autre'];

const LEVEL_LABELS = {
  categorie: 'Catégorie identifiée',
  famille:   'Famille identifiée',
  modele:    'Modèle identifié',
  appareil:  'Appareil identifié',
};

const CATEGORY_TEXTS = {
  ligne:      'avion de ligne',
  militaire:  'appareil militaire',
  collection: 'avion de collection',
  autre:      'autre aéronef',
};

/**
 * Confiance 0–100 (Gemini) → 0–1 (colonne captures.confidence), arrondie
 * au centième. null si la valeur n'est pas un nombre.
 */
export function percentToRatio(percent) {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) return null;
  return Math.round(Math.min(100, Math.max(0, percent))) / 100;
}

/** Une fiche venue de Wikidata sans ajout au catalogue a pour id un numéro « Q… ». */
export function isCatalogueId(id) {
  return typeof id === 'string' && id !== '' && !/^Q\d+$/.test(id);
}

/**
 * Un seul modèle affiché ? Il faut un premier candidat sûr à 70 ou plus,
 * et un niveau plus précis que la catégorie : une catégorie n'est pas un
 * modèle qu'on peut ajouter au Hangar (décision d'équipe du 07/12/2026).
 */
export function isConfident(result) {
  const first = result?.candidats?.[0];
  return Boolean(first) && result.niveau !== 'categorie' && first.confiance >= CONFIDENCE_THRESHOLD;
}

/**
 * Clé d'un candidat à l'écran : son identifiant du catalogue (ou son numéro
 * Wikidata), sinon le nom donné par Gemini.
 */
export function candidateKey(candidat) {
  return candidat.aircraft_id ?? candidat.nom;
}

/**
 * Identifiants du catalogue des candidats proposés par Gemini : seul un
 * avion de cette liste rapporte des points (voir lib/points.js).
 */
export function proposedCatalogueIds(result) {
  const ids = (result?.candidats ?? []).map(c => c.aircraft_id).filter(isCatalogueId);
  return [...new Set(ids)];
}

/**
 * Ligne du niveau atteint, toujours affichée sur le résultat :
 * « Famille identifiée : Airbus A320 », « Catégorie identifiée : avion de ligne ».
 */
export function levelText(result) {
  const first = result?.candidats?.[0];
  // niveau null : aucun candidat (pas d'aéronef visible, ou trop loin ou
  // trop flou pour proposer un modèle), ou réponse de Gemini illisible
  if (!result?.niveau || !first) return 'Aucun modèle identifié';
  if (result.niveau === 'categorie') {
    return `${LEVEL_LABELS.categorie} : ${CATEGORY_TEXTS[result.categorie] ?? CATEGORY_TEXTS.autre}`;
  }
  const name = result.fichesById?.[first.aircraft_id]?.name ?? first.nom;
  return `${LEVEL_LABELS[result.niveau]} : ${name}`;
}
