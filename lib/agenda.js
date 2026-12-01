/**
 * lib/agenda.js
 *
 * Fichier .ics d'un événement du Calendrier, pour le bouton « Ajouter à mon
 * agenda » (route /api/evenements/[id]/agenda). Format iCalendar (RFC 5545),
 * compris par les agendas Apple, Google et Outlook. Écrit à la main : pas de
 * dépendance en plus.
 *
 * Les meetings sont des événements « sur la journée » : seules les dates
 * comptent (pas d'heures), et la date de fin d'un .ics est le lendemain du
 * dernier jour (exclue).
 */

/** « 2027-06-14 » → « 20270614 ». */
const icsDate = isoDate => isoDate.replaceAll('-', '')

/** Lendemain d'une date AAAA-MM-JJ (calcul en UTC : pas de souci d'heure d'été). */
function nextDay(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

/** Échappe le texte : virgules, points-virgules, antislash et retours à la ligne. */
function escapeText(text) {
  return String(text)
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replace(/\r?\n/g, '\\n')
}

/**
 * Coupe une ligne trop longue (75 octets maximum par ligne dans un .ics) :
 * la suite repart sur une nouvelle ligne qui commence par une espace.
 */
function foldLine(line) {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const parts = []
  let current = ''
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74 // l'espace de début compte
    if (new TextEncoder().encode(current + char).length > limit) {
      parts.push(current)
      current = ''
    }
    current += char
  }
  parts.push(current)
  return parts.join('\r\n ')
}

/**
 * Contenu du fichier .ics d'un événement de la table events.
 * @param {{ id: string, name: string, place: string, starts_on: string,
 *           ends_on: string | null, note: string | null, url: string | null }} event
 * @returns {string}
 */
export function eventToIcs(event) {
  const lastDay = event.ends_on ?? event.starts_on
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const description = [event.note, event.url, 'Ajouté depuis Flight Hunter'].filter(Boolean).join('\n')

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Flight Hunter//Calendrier//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@flight-hunter`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(event.starts_on)}`,
    `DTEND;VALUE=DATE:${icsDate(nextDay(lastDay))}`,
    `SUMMARY:${escapeText(event.name)}`,
    `LOCATION:${escapeText(event.place)}`,
    `DESCRIPTION:${escapeText(description)}`,
    ...(event.url ? [`URL:${event.url}`] : []),
    'TRANSP:TRANSPARENT', // n'apparaît pas comme « occupé » toute la journée
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  // Les .ics utilisent des fins de ligne Windows (\r\n), fichier compris
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
