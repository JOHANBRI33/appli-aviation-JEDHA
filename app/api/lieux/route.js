/**
 * app/api/lieux/route.js — GET /api/lieux?q=toul
 *
 * Recherche d'une ville de France pour « Où vas-tu ? » (onglet Musées du
 * Calendrier) : jusqu'à 5 communes, avec leur position.
 *
 * Source : le géocodeur public de l'IGN (Géoplateforme, qui remplace l'API
 * Adresse de data.gouv.fr), gratuit et sans clé. Appelé depuis le serveur :
 * le navigateur ne contacte que notre site. Ouvert à tous (le Calendrier
 * est public) ; on n'envoie que le texte tapé, jamais la position.
 *
 * Réponse : { places: [{ name, context, lat, lon }] }
 *   context : « 31, Haute-Garonne, Occitanie »
 */

import { cacheLife } from 'next/cache'
import { normalizeText } from '@/lib/texte'

const GEOCODER = 'https://data.geopf.fr/geocodage/search'
const MAX_LENGTH = 60

/** Communes qui commencent par ce texte. Gardé un jour par texte (normalisé). */
async function searchPlaces(query) {
  'use cache'
  cacheLife('days')

  const url = new URL(GEOCODER)
  url.searchParams.set('q', query)
  url.searchParams.set('type', 'municipality')
  url.searchParams.set('autocomplete', '1')
  url.searchParams.set('limit', '5')

  const response = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Géocodeur ${response.status}`)
  const body = await response.json()

  return (body.features ?? []).map(feature => ({
    name: feature.properties.city ?? feature.properties.name,
    context: feature.properties.context ?? '',
    lat: feature.geometry.coordinates[1],
    lon: feature.geometry.coordinates[0],
  }))
}

export async function GET(request) {
  const raw = new URL(request.url).searchParams.get('q') ?? ''
  const query = raw.trim().slice(0, MAX_LENGTH)
  // Le géocodeur demande au moins 3 caractères
  if (normalizeText(query).replace(/[^a-z0-9]/g, '').length < 3) {
    return Response.json({ places: [] })
  }

  try {
    return Response.json({ places: await searchPlaces(normalizeText(query)) })
  } catch (error) {
    console.error('/api/lieux :', error.message)
    return Response.json({ places: [], error: 'La recherche de ville ne répond pas. Réessaie dans un instant.' }, { status: 502 })
  }
}
