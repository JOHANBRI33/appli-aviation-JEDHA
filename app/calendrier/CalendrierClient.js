'use client';

/**
 * app/calendrier/CalendrierClient.js
 *
 * Filtres par mois et liste des événements de l'écran Calendrier (écran 12).
 * Seul morceau interactif de l'écran : il garde en mémoire le mois choisi.
 * Chaque événement daté propose « Ajouter à mon agenda » (fichier .ics de
 * /api/evenements/[id]/agenda) ; le jour J, un encart invite à scanner.
 * Les filtres proposés sont les mois qui ont au moins un événement ; quand la
 * liste couvre plusieurs saisons, ils portent aussi l'année (« Mai 2028 »).
 *
 * Props :
 *   events  {object[]}  événements de la table events (lib/evenements.js), déjà triés par date
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPinIcon, ExternalLinkIcon, CalendarPlusIcon, CameraIcon } from '@/components/icons';

const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const MONTHS_SHORT = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const dayOf = date => Number(date.slice(8, 10));
const monthOf = date => Number(date.slice(5, 7));

/** « Du 14 au 20 juin », « 11 et 12 septembre », « 14 juillet » ou « Mai, date à venir ». */
function datesLabel(event) {
  if (!event.start) return `${MONTHS[event.month - 1].replace('.', '')}, date à venir`;
  const start = `${dayOf(event.start)} ${MONTHS_LONG[monthOf(event.start) - 1]}`;
  if (!event.end || event.end === event.start) return start;
  const sameMonth = monthOf(event.start) === monthOf(event.end);
  const end = `${dayOf(event.end)} ${MONTHS_LONG[monthOf(event.end) - 1]}`;
  // Un week-end : « 11 et 12 septembre »
  if (sameMonth && dayOf(event.end) === dayOf(event.start) + 1) return `${dayOf(event.start)} et ${end}`;
  return `Du ${sameMonth ? dayOf(event.start) : start} au ${end}`;
}

/** Clé d'un mois précis : « 2027-5 » (mai 2027 et mai 2028 sont deux filtres). */
const monthKey = event => `${event.season}-${event.month}`;

/** Date du jour à Paris (AAAA-MM-JJ). */
const parisToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

/** 'today' si l'événement commence aujourd'hui, 'ongoing' s'il a commencé avant, sinon null. */
function liveStatus(event, today) {
  if (!today || !event.start) return null;
  if (event.start === today) return 'today';
  if (event.start < today && today <= (event.end ?? event.start)) return 'ongoing';
  return null;
}

export default function CalendrierClient({ events }) {
  const [month, setMonth] = useState(null); // clé du mois choisi, null = tous
  // Date du jour lue dans le navigateur, après l'affichage : la page est mise
  // en cache côté serveur, sa date à elle pourrait dater de la veille.
  const [today, setToday] = useState(null);
  useEffect(() => {
    // Lue un tour plus tard (règle react-hooks/set-state-in-effect)
    const timer = setTimeout(() => setToday(parisToday()), 0);
    return () => clearTimeout(timer);
  }, []);

  if (events.length === 0) return <NoEvents />;

  const severalSeasons = new Set(events.map(event => event.season)).size > 1;
  const months = [...new Map(events.map(event => [monthKey(event), event])).values()];
  const filters = [
    { id: null, label: 'Tous' },
    ...months.map(event => ({
      id: monthKey(event),
      label: severalSeasons ? `${MONTHS[event.month - 1]} ${event.season}` : MONTHS[event.month - 1],
    })),
  ];
  const shown = month === null ? events : events.filter(event => monthKey(event) === month);

  return (
    <div className="flex flex-col gap-3">
      {/* Filtres par mois : défilent horizontalement si l'écran est étroit */}
      <div role="group" aria-label="Filtrer par mois" className="-mx-6 flex gap-2 overflow-x-auto px-6">
        {filters.map(({ id, label }) => {
          const active = month === id;
          return (
            // Bouton de 44 px de haut (cible tactile), pastille dedans
            <button
              key={id ?? 'tous'}
              type="button"
              aria-pressed={active}
              onClick={() => setMonth(id)}
              className="flex min-h-11 shrink-0 items-center"
            >
              <span
                className={`gloss rounded-full border px-3.5 py-2 text-sm leading-4.5
                            ${active
                              ? 'border-brand-navy bg-brand-navy font-semibold text-on-brand'
                              : 'border-line bg-surface-raised font-medium text-ink'}`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Nombre d'événements, annoncé quand le filtre change */}
      <p aria-live="polite" className="sr-only">
        {shown.length} événement{shown.length > 1 ? 's' : ''}
      </p>

      <ul className="flex flex-col gap-3">
        {shown.map(event => (
          <li key={event.id}>
            <EventRow event={event} live={liveStatus(event, today)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Ligne d'un événement (composant « Ligne événement » du Figma). */
function EventRow({ event, live }) {
  return (
    <article className={`flex flex-col gap-3 rounded-lg border bg-surface-raised p-3
                         ${live ? 'border-brand-blue' : 'border-line'}`}>
      {live && <LiveBanner live={live} />}
      <div className="flex gap-3.5">
        {/* Pastille de date : jour et mois, ou mois seul si la date n'est pas connue */}
        <div aria-hidden="true" className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-sm bg-brand-navy text-on-brand">
          {event.start ? (
            <>
              <span className="font-display text-[30px] leading-7.5 font-bold">{dayOf(event.start)}</span>
              <span className="font-mono text-[11px] font-medium uppercase">{MONTHS_SHORT[monthOf(event.start) - 1]}</span>
            </>
          ) : (
            <>
              <span className="font-display text-xl leading-6 font-bold uppercase">{MONTHS_SHORT[event.month - 1]}</span>
              <span className="font-mono text-[9px] font-medium uppercase">à venir</span>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="typo-item-title text-ink">{event.name}</h2>
          <p className="typo-body-sm text-ink">{datesLabel(event)}</p>
          <p className="typo-body-sm flex items-center gap-1 text-ink-muted">
            <MapPinIcon className="h-3.5 w-3.5" />
            <span className="truncate">{event.place}</span>
          </p>
          {event.note && <p className="typo-credit text-ink-muted">{event.note}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {event.url && (
              <a
                href={event.url}
                target="_blank"
                rel="noopener noreferrer"
                className="gloss flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-raised px-3.5 text-[13px] font-semibold text-brand-blue"
              >
                {/* Un événement repéré sur OpenAgenda renvoie vers sa page OpenAgenda */}
                {event.source === 'openagenda' ? 'Voir sur OpenAgenda' : 'Site officiel'}
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                <span className="sr-only">{event.source === 'openagenda' ? ' : ' : ' de '}{event.name} (nouvel onglet)</span>
              </a>
            )}
            {/* Fichier .ics : le téléphone propose de l'ajouter à son agenda.
                Pas pour un événement sans dates, ni le jour même. */}
            {event.start && !live && (
              <a
                href={`/api/evenements/${event.id}/agenda`}
                download={`${event.id}.ics`}
                className="gloss flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-raised px-3.5 text-[13px] font-semibold text-brand-blue"
              >
                <CalendarPlusIcon className="h-3.5 w-3.5" />
                Ajouter à mon agenda
                <span className="sr-only"> : {event.name}</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/** Encart du jour J : le meeting a lieu aujourd'hui, on invite à scanner. */
function LiveBanner({ live }) {
  return (
    <div className="flex items-center gap-3 rounded-sm bg-brand-blue-soft p-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="typo-item-title text-ink">{live === 'today' ? 'C’est aujourd’hui !' : 'C’est en ce moment !'}</p>
        <p className="typo-body-sm text-ink-muted">Tu y es ? Prends les avions en photo.</p>
      </div>
      <Link
        href="/photo?camera=1"
        className="typo-label flex h-11 shrink-0 items-center gap-2 rounded-md bg-brand-blue px-4 text-on-brand active:bg-brand-blue-strong btn-3d"
      >
        <CameraIcon className="h-5 w-5" />
        Scanner
      </Link>
    </div>
  );
}

/** Aucun meeting à venir (fin de saison, dates de la suivante pas encore relues). */
function NoEvents() {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-line bg-surface-raised p-4">
      <h2 className="typo-title-md text-ink">Aucun meeting annoncé</h2>
      <p className="typo-body text-ink-muted">
        Les dates de la prochaine saison arrivent au fil des annonces des organisateurs. Reviens bientôt !
      </p>
    </div>
  );
}
