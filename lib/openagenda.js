/**
 * lib/openagenda.js
 *
 * Repère les meetings et spectacles aériens à venir publiés sur OpenAgenda,
 * pour proposer de nouveaux événements à l'écran Calendrier.
 *
 * Source : le jeu de données public « Événements publics – OpenAgenda »
 * d'Opendatasoft (copie de tout OpenAgenda), interrogé par son API Explore
 * v2.1, sans clé : https://public.opendatasoft.com/explore/dataset/evenements-publics-openagenda/
 *
 * Le flux est bruité (une expo sur l'aviation, une conférence…) : on garde
 * seulement les titres qui ressemblent à un meeting, et l'équipe relit
 * chaque proposition avant qu'elle s'affiche (colonne verified, migration 005).
 *
 * Serveur uniquement : appelé par la route /api/evenements/import.
 */

import 'server-only'

const API_URL =
  'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records'

// Mots-clés cherchés dans OpenAgenda : une requête par mot-clé (100 résultats max chacune)
const KEYWORDS = ['meeting aérien', 'spectacle aérien', 'show aérien', 'fête aérienne', 'airshow']

// Un titre est gardé s'il correspond à l'une de ces formes. Le mot-clé seul ne
// suffit pas : OpenAgenda le trouve aussi dans de longues descriptions.
const TITLE_PATTERN =
  /meeting a[ée]rien|spectacle a[ée]rien|show a[ée]rien|f[êe]te (a[ée]rienne|de l.air)|air ?show|patrouille de france|journ[ée]es? portes ouvertes.*(base a[ée]rienne|a[ée]ro)/i

const REQUEST_TIMEOUT_MS = 15_000

/** « 2027-05-27 », dans le fuseau de Paris, depuis une date ISO d'OpenAgenda. */
function parisDate(isoDate) {
  if (!isoDate) return null
  // Le format suédois (sv-SE) écrit justement les dates en AAAA-MM-JJ
  return new Date(isoDate).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
}

/** « Lyon – Aéroport de Bron », ou la ville seule, ou le nom du lieu seul. */
function placeOf(record) {
  const { location_city: city, location_name: name } = record
  if (city && name && name !== city) return `${city} – ${name}`
  return city || name || 'Lieu à préciser'
}

/** Une ligne de la table events (migration 005) depuis un résultat OpenAgenda. */
function toEventRow(record) {
  const startsOn = parisDate(record.firstdate_begin)
  const endsOn = parisDate(record.lastdate_end)
  return {
    id: `openagenda-${record.uid}`,
    name: record.title_fr,
    place: placeOf(record),
    season: Number(startsOn.slice(0, 4)),
    month: Number(startsOn.slice(5, 7)),
    starts_on: startsOn,
    // Un événement d'un seul jour n'a pas de date de fin
    ends_on: endsOn && endsOn > startsOn ? endsOn : null,
    // Dates publiées par l'organisateur lui-même sur OpenAgenda
    confirmed: true,
    note: 'Repéré sur OpenAgenda',
    url: record.canonicalurl ?? null,
    source: 'openagenda',
    source_id: String(record.uid),
    verified: false,
  }
}

/** Résultats OpenAgenda pour un mot-clé, à partir d'aujourd'hui. */
async function searchKeyword(keyword, fromDate) {
  const params = new URLSearchParams({
    // Recherche plein texte sur le mot-clé, et seulement les événements à venir
    where: `"${keyword}" and firstdate_begin >= date'${fromDate}'`,
    select: 'uid, title_fr, firstdate_begin, lastdate_end, location_name, location_city, canonicalurl',
    order_by: 'firstdate_begin',
    limit: '100',
    lang: 'fr',
    timezone: 'Europe/Paris',
  })

  const response = await fetch(`${API_URL}?${params}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error(`OpenAgenda (« ${keyword} ») a répondu ${response.status}`)
  }
  const { results } = await response.json()
  return results ?? []
}

/**
 * Meetings aériens à venir repérés sur OpenAgenda, prêts à insérer dans la
 * table events (verified = false). Sans doublon : un même événement trouvé
 * par plusieurs mots-clés n'est gardé qu'une fois.
 *
 * @returns {Promise<{ rows: object[], seen: number }>}
 *          rows : événements retenus ; seen : résultats bruts avant le tri
 */
export async function findUpcomingAirshows() {
  const today = parisDate(new Date().toISOString())
  const byUid = new Map()
  let seen = 0

  // Une requête après l'autre : on ne bombarde pas l'API
  for (const keyword of KEYWORDS) {
    const records = await searchKeyword(keyword, today)
    seen += records.length
    for (const record of records) {
      if (!record.uid || !record.title_fr || !record.firstdate_begin) continue
      if (!TITLE_PATTERN.test(record.title_fr)) continue
      byUid.set(record.uid, record)
    }
  }

  return { rows: [...byUid.values()].map(toEventRow), seen }
}
