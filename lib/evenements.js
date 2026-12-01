/**
 * lib/evenements.js
 *
 * Meetings et salons aériens à venir, affichés par l'écran Calendrier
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

/** Date du jour à Paris, au format AAAA-MM-JJ (le format suédois s'écrit ainsi). */
function parisToday() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
}

/**
 * Un événement est encore à venir si son dernier jour n'est pas passé.
 * Sans dates (« date à venir »), on le garde jusqu'à la fin de son mois.
 */
function isUpcoming(event, today) {
  const lastDay = event.ends_on ?? event.starts_on
  if (lastDay) return lastDay >= today
  const thisYear = Number(today.slice(0, 4))
  const thisMonth = Number(today.slice(5, 7))
  return event.season > thisYear || (event.season === thisYear && event.month >= thisMonth)
}

/**
 * Événements à venir (relus et visibles), toutes saisons confondues, dans la
 * forme qu'attend CalendrierClient :
 *   id, name, place, season, month, start/end (AAAA-MM-JJ ou null),
 *   confirmed, note, url, source ('manuel' ou 'openagenda')
 * Une date encore inconnue a `start: null` : l'écran affiche alors seulement
 * le mois et « date à venir ». Les événements terminés disparaissent seuls :
 * plus de saison à changer à la main chaque année.
 *
 * Mise en cache une heure : un événement validé dans Supabase apparaît (et un
 * événement terminé disparaît) au plus tard une heure après. Client sans
 * cookies, car la table est publique et un cache ne peut pas dépendre de la
 * session.
 *
 * @returns {Promise<object[]>}
 */
export async function getUpcomingEvents() {
  'use cache'
  cacheLife('hours')

  const today = parisToday()
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
  const { data, error } = await supabase
    .from('events')
    .select('id, name, place, season, month, starts_on, ends_on, confirmed, note, url, source')
    // Les saisons passées ne sont même pas lues
    .gte('season', Number(today.slice(0, 4)))

  // Erreur Supabase : on la remonte (page d'erreur) plutôt que d'afficher
  // un calendrier vide à tort
  if (error) throw new Error(`Lecture du calendrier impossible : ${error.message}`)

  return data
    .filter(event => isUpcoming(event, today))
    .map(({ starts_on, ends_on, ...event }) => ({ ...event, start: starts_on, end: ends_on }))
}
