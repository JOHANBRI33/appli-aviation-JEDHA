/**
 * lib/evenements.js
 *
 * Meetings et salons aériens de la saison, affichés par l'écran Calendrier
 * (app/calendrier). Lus dans la table Supabase « events » (migration 005).
 *
 * Deux sources alimentent la table :
 *   - l'équipe, à la main (source 'manuel') ;
 *   - OpenAgenda, chaque semaine, par la route /api/evenements/import
 *     (source 'openagenda', verified = false).
 * La RLS ne laisse lire que les événements relus par l'équipe et visibles :
 * un événement repéré automatiquement n'apparaît qu'après validation.
 *
 * Serveur uniquement.
 */

import 'server-only'
import { cacheLife } from 'next/cache'
import { createClient } from '@supabase/supabase-js'

export const SEASON = 2027

/**
 * Événements de la saison, dans la forme qu'attend CalendrierClient :
 *   id, name, place, month, start/end (AAAA-MM-JJ ou null), confirmed, note, url
 * Une date encore inconnue a `start: null` : l'écran affiche alors seulement
 * le mois et « date à venir ».
 *
 * Mise en cache une heure : un événement validé dans Supabase apparaît donc
 * au plus tard une heure après. Client sans cookies, car la table est
 * publique et un cache ne peut pas dépendre de la session.
 *
 * @returns {Promise<object[]>}
 */
export async function getSeasonEvents() {
  'use cache'
  cacheLife('hours')

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
  const { data, error } = await supabase
    .from('events')
    .select('id, name, place, month, starts_on, ends_on, confirmed, note, url')
    .eq('season', SEASON)

  // Erreur Supabase : on la remonte (page d'erreur) plutôt que d'afficher
  // un calendrier vide à tort
  if (error) throw new Error(`Lecture du calendrier impossible : ${error.message}`)

  return data.map(({ starts_on, ends_on, ...event }) => ({
    ...event,
    start: starts_on,
    end: ends_on,
  }))
}
