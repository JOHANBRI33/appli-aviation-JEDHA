'use server';

/**
 * app/photo/actions.js — Server Actions de l'écran /photo
 *
 * addWikidataAircraft : un avion reconnu par Gemini mais absent du catalogue
 * a une fiche lue sur Wikidata, désignée par son numéro « Q… ». C'est le cas
 * pour un visiteur (l'ajout automatique de /api/identifier est réservé aux
 * comptes) : après son inscription ou sa connexion, « Ajouter à mon Hangar »
 * passe par ici pour ajouter l'avion au catalogue (verified = false), puis
 * la capture est créée comme d'habitude.
 *
 * Le serveur relit la fiche sur Wikidata lui-même : on ne fait jamais
 * confiance à une fiche envoyée par le navigateur. Session vérifiée ici,
 * sans compter sur proxy.js.
 */

import { getCurrentUser } from '@/lib/auth';
import { fetchAircraftFiche } from '@/lib/wikidata';
import { addToCatalogue, findByWikidataId } from '@/lib/catalogue';

const CATEGORIES = new Set(['ligne', 'militaire', 'collection', 'autre']);
const FAILED = 'Cet avion n’a pas pu être ajouté au catalogue. Réessaie dans un instant.';

/**
 * @param {{ wikidataId: string, name: string, category?: string }} input
 *   wikidataId : numéro Wikidata (« Q123 ») de la fiche affichée ;
 *   name : nom donné par Gemini ; category : catégorie donnée par Gemini
 * @returns {Promise<{ ok: true, id: string } | { ok: false, code?: 'logged-out', message: string }>}
 */
export async function addWikidataAircraft({ wikidataId, name, category } = {}) {
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: 'logged-out', message: 'Connecte-toi pour garder cet avion.' };

  if (typeof wikidataId !== 'string' || !/^Q\d+$/.test(wikidataId)
      || typeof name !== 'string' || !name.trim() || name.length > 200) {
    return { ok: false, message: FAILED };
  }

  try {
    // Déjà au catalogue (ajouté depuis par quelqu'un d'autre) ?
    const known = await findByWikidataId(wikidataId);
    if (known) return { ok: true, id: known.id };

    // Fiche relue sur Wikidata : elle doit désigner le même avion
    const fiche = await fetchAircraftFiche(name, CATEGORIES.has(category) ? category : 'autre');
    if (!fiche || fiche.wikidata_id !== wikidataId) return { ok: false, message: FAILED };

    const added = await addToCatalogue(fiche, name);
    return added ? { ok: true, id: added.id } : { ok: false, message: FAILED };
  } catch (err) {
    console.warn(`addWikidataAircraft: ajout impossible pour ${wikidataId} :`, err.message);
    return { ok: false, message: FAILED };
  }
}
