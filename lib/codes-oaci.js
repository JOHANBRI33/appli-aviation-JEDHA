/**
 * lib/codes-oaci.js — code de type OACI (« A320 », « B738 ») → avion du catalogue
 *
 * Serveur uniquement. Lit la table aircraft_icao_types (migration 005,
 * remplie par supabase/seed/icao_types.sql) pour que la carte /ciel puisse
 * relier un avion en vol à sa fiche et à sa rareté.
 *
 * Table publique : client sans cookies et 'use cache' d'une heure, comme le
 * catalogue du Hangar (Supabase n'a pas de quota à protéger, le cache en
 * mémoire de chaque instance suffit).
 *
 * Si la table n'existe pas encore (migration 005 pas encore exécutée) ou
 * si la lecture échoue : carte sans correspondance (aucun lien vers les
 * fiches), réessayée une minute plus tard. La carte marche quand même.
 */

import 'server-only';
import { cacheLife } from 'next/cache';
import { createClient } from '@supabase/supabase-js';

/**
 * @returns {Promise<Record<string, { id: string, name: string, rarity: number | null }>>}
 *   ex. { B738: { id: 'b737', name: 'Boeing 737', rarity: 1 } }
 */
export async function getIcaoTypeMap() {
  'use cache';

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  // aircraft(...) : la fiche liée par la clé étrangère. Un avion masqué
  // (visible = false) n'est pas lisible : aircraft vaut alors null.
  const { data, error } = await supabase
    .from('aircraft_icao_types')
    .select('icao_type, aircraft(id, name, rarity)');

  if (error) {
    console.warn(`[codes-oaci] correspondance indisponible : ${error.message}`);
    cacheLife({ stale: 60, revalidate: 60, expire: 60 });
    return {};
  }

  cacheLife('hours');
  const map = {};
  for (const row of data) {
    if (row.aircraft) map[row.icao_type] = row.aircraft;
  }
  return map;
}
