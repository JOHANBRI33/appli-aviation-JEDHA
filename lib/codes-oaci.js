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
 * @returns {Promise<Record<string, { id: string, name: string, rarity: number | null,
 *   match: 'exact' | 'family', typeName: string | null }>>}
 *   ex. { A319: { id: 'a320', name: 'Airbus A320', rarity: 1, match: 'family', typeName: 'Airbus A319' } }
 */
export async function getIcaoTypeMap() {
  'use cache';

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  // aircraft(...) : la fiche liée par la clé étrangère. Un avion masqué
  // (visible = false) n'est pas lisible : aircraft vaut alors null.
  let { data, error } = await supabase
    .from('aircraft_icao_types')
    .select('icao_type, match_kind, type_name, aircraft(id, name, rarity)');

  // Migration 006 pas encore exécutée (colonnes absentes) : sans elles,
  // tous les codes sont considérés comme des modèles exacts
  if (error && /match_kind|type_name/.test(error.message)) {
    ({ data, error } = await supabase
      .from('aircraft_icao_types')
      .select('icao_type, aircraft(id, name, rarity)'));
  }

  if (error) {
    console.warn(`[codes-oaci] correspondance indisponible : ${error.message}`);
    cacheLife({ stale: 60, revalidate: 60, expire: 60 });
    return {};
  }

  cacheLife('hours');
  const map = {};
  for (const row of data) {
    if (!row.aircraft) continue;
    map[row.icao_type] = {
      ...row.aircraft,
      // 'family' : la fiche est celle d'un avion de la même famille
      match: row.match_kind === 'family' ? 'family' : 'exact',
      typeName: row.type_name ?? null, // ex. « Airbus A319 »
    };
  }
  return map;
}
