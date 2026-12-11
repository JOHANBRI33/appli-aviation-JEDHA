/**
 * lib/musees.js
 *
 * Musées d'aviation de France (table « museums », migration 015), affichés
 * dans l'onglet Musées du Calendrier et sur la carte du Ciel.
 *
 * La table est remplie par npm run import:musees (Wikidata, relu par
 * l'équipe) et seule la RLS décide de ce qui est lisible : un musée
 * n'apparaît que s'il est relu (verified) et visible.
 *
 * Serveur uniquement.
 */

import 'server-only'
import { cacheLife } from 'next/cache'
import { createClient } from '@supabase/supabase-js'

/**
 * Tous les musées affichables, triés par nom :
 *   id, name, city, department, lat, lon, url, wikipedia_url,
 *   image_url, image_author, image_license, image_license_url, image_source_url
 *
 * Mis en cache une heure (un musée validé apparaît au plus tard une heure
 * après). Client sans cookies : la table est publique.
 * Table absente (migration 015 pas encore exécutée) : liste vide, l'écran
 * affiche « Les musées arrivent bientôt » au lieu d'une erreur.
 *
 * @returns {Promise<object[]>}
 */
export async function getMuseums() {
  'use cache'
  cacheLife('hours')

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
  const { data, error } = await supabase
    .from('museums')
    .select('id, name, city, department, lat, lon, url, wikipedia_url, image_url, image_author, image_license, image_license_url, image_source_url')
    .order('name')

  if (error) {
    // 42P01 (Postgres) / PGRST205 (API) : la table n'existe pas encore
    if (error.code === '42P01' || error.code === 'PGRST205') return []
    throw new Error(`Lecture des musées impossible : ${error.message}`)
  }
  return data
}
