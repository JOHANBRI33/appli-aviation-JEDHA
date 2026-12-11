/**
 * app/calendrier/page.js — Server Component
 *
 * Écran « Sorties aviation », deux onglets (SortiesTabs.js) :
 *   - Meetings (écran 12 du Figma « Écrans MVP ») : les meetings et salons
 *     aériens à venir (les événements terminés disparaissent seuls),
 *     filtrables par mois ;
 *   - Musées (décision d'équipe du 10/12/2026) : les musées d'aviation de
 *     France, autour de moi ou d'une ville (MuseesClient.js).
 *
 * Les événements viennent de la table Supabase « events » (lib/evenements.js) :
 * saisis par l'équipe ou repérés chaque semaine sur OpenAgenda, et toujours
 * relus avant d'apparaître. Le filtre par mois est dans le composant client
 * CalendrierClient.
 */

import SkyBackground from '@/components/SkyBackground';
import AirshowSky from '@/components/AirshowSky';
import BackButton from '@/components/BackButton';
import HomeLogoLink from '@/components/HomeLogoLink';
import { Suspense } from 'react';
import { getUpcomingEvents } from '@/lib/evenements';
import { getMuseums } from '@/lib/musees';
import CalendrierClient from './CalendrierClient';
import MuseesClient from './MuseesClient';
import SortiesTabs from './SortiesTabs';

export const metadata = { title: 'Sorties aviation — Flight Hunter' };

/** Ordre chronologique ; un événement sans date se place en tête de son mois. */
function byDate(a, b) {
  return a.season - b.season || a.month - b.month || (a.start ?? '').localeCompare(b.start ?? '');
}

/** « Saison 2027 », « Saisons 2027 et 2028 », ou rien s'il n'y a aucun événement. */
function seasonsLabel(events) {
  const seasons = [...new Set(events.map(event => event.season))];
  if (seasons.length === 0) return null;
  if (seasons.length === 1) return `Saison ${seasons[0]}`;
  return `Saisons ${seasons.slice(0, -1).join(', ')} et ${seasons.at(-1)}`;
}

export default async function CalendrierPage() {
  const [allEvents, museums] = await Promise.all([getUpcomingEvents(), getMuseums()]);
  const events = allEvents.sort(byDate);
  const subtitle = seasonsLabel(events);

  const meetings = (
    <>
      {subtitle && <p className="typo-body-sm pb-3 text-ink-muted">{subtitle}</p>}
      <CalendrierClient events={events} />
      <p className="typo-credit pt-6 text-ink-muted">
        Dates annoncées par les organisateurs ou repérées sur OpenAgenda, relues par l’équipe.
        Elles peuvent changer : vérifie avant de partir.
      </p>
    </>
  );
  const museumsTab = (
    <>
      <MuseesClient museums={museums} />
      <p className="typo-credit pt-6 text-ink-muted">
        Musées d’aviation de France repérés sur Wikidata, relus par l’équipe. Horaires et tarifs :
        vérifie sur le site du musée avant de partir. Distances à vol d’oiseau.
      </p>
    </>
  );

  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:max-w-3xl lg:pt-8">
      <SkyBackground flyers={false} />
      {/* Meeting aérien dans le ciel : looping, patrouille, croisement */}
      <AirshowSky />

      {/* Retour à gauche, logo vers l'accueil à droite */}
      <div className="flex items-center justify-between">
        <BackButton />
        <HomeLogoLink />
      </div>

      <header className="flex flex-col gap-0.5 pb-4.5">
        <h1 className="typo-title-lg text-ink">Sorties aviation</h1>
      </header>

      {/* useSearchParams (onglet dans l'adresse) : dans un <Suspense> */}
      <Suspense fallback={meetings}>
        <SortiesTabs meetings={meetings} museums={museumsTab} />
      </Suspense>
    </main>
  );
}
