/**
 * app/api/evenements/import/route.js
 *
 * Tâche automatique du Calendrier : cherche sur OpenAgenda les meetings
 * aériens à venir (lib/openagenda.js) et ajoute les nouveaux dans la table
 * events avec verified = false. L'équipe les relit ensuite dans Supabase :
 * rien ne s'affiche à l'écran avant validation.
 *
 * Lancée chaque lundi à 6 h (UTC) par Vercel Cron (vercel.json).
 *
 * 🔒  RÉSERVÉE À LA TÂCHE AUTOMATIQUE
 * Vercel envoie « Authorization: Bearer <CRON_SECRET> ». Sans ce secret, la
 * route répond 401 : personne d'autre ne peut écrire dans la table. Pour la
 * lancer à la main, envoyer le même en-tête (voir CLAUDE.md).
 */

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { findUpcomingAirshows } from '@/lib/openagenda'

export async function GET(request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Accès réservé à la tâche automatique.' }, { status: 401 })
  }

  const supabase = createAdminClient()
  if (!supabase) {
    return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY manquante.' }, { status: 500 })
  }

  let found
  try {
    found = await findUpcomingAirshows()
  } catch (error) {
    console.error('[evenements/import]', error)
    return NextResponse.json({ error: 'OpenAgenda ne répond pas, nouvel essai lundi prochain.' }, { status: 502 })
  }

  if (found.rows.length === 0) {
    return NextResponse.json({ resultatsOpenAgenda: found.seen, meetingsRetenus: 0, nouveauxARelire: 0 })
  }

  // Ajoute seulement les événements que la table n'a pas encore : un
  // événement déjà relu (ou écarté) par l'équipe n'est jamais modifié.
  const { data, error } = await supabase
    .from('events')
    .upsert(found.rows, { onConflict: 'source,source_id', ignoreDuplicates: true })
    .select('id')

  if (error) {
    console.error('[evenements/import]', error)
    return NextResponse.json({ error: `Écriture impossible : ${error.message}` }, { status: 500 })
  }

  // Résumé lisible dans les logs Vercel
  return NextResponse.json({
    resultatsOpenAgenda: found.seen,
    meetingsRetenus: found.rows.length,
    nouveauxARelire: data.length,
  })
}
