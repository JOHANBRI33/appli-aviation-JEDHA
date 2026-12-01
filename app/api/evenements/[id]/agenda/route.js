/**
 * app/api/evenements/[id]/agenda/route.js
 *
 * Bouton « Ajouter à mon agenda » du Calendrier : renvoie le fichier .ics de
 * l'événement (lib/agenda.js). Le téléphone le propose alors à son agenda.
 *
 * Lecture avec la clé publique : la RLS ne laisse lire que les événements
 * relus et visibles. Un événement sans dates n'a pas de fichier (404).
 */

import { createClient } from '@supabase/supabase-js'
import { eventToIcs } from '@/lib/agenda'

// Identifiants de la table events : minuscules, chiffres et tirets
const ID_PATTERN = /^[a-z0-9-]{1,120}$/

export async function GET(request, { params }) {
  const { id } = await params
  if (!ID_PATTERN.test(id)) return new Response('Événement introuvable.', { status: 404 })

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
  const { data: event, error } = await supabase
    .from('events')
    .select('id, name, place, starts_on, ends_on, note, url')
    .eq('id', id)
    .maybeSingle()

  if (error) {
    console.error('[evenements/agenda]', error.message)
    return new Response('Agenda indisponible, réessaie dans un instant.', { status: 500 })
  }
  if (!event?.starts_on) return new Response('Événement introuvable ou sans dates.', { status: 404 })

  return new Response(eventToIcs(event), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.id}.ics"`,
      // Les dates peuvent être corrigées par l'équipe : pas de cache long
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
