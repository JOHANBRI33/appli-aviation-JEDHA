/**
 * app/calendrier/page.js — Server Component
 *
 * Écran « Shows & meetings » (écran 12 du Figma « Écrans MVP ») : les
 * meetings et salons aériens de la saison, filtrables par mois.
 *
 * Les événements viennent de la table Supabase « events » (lib/evenements.js) :
 * saisis par l'équipe ou repérés chaque semaine sur OpenAgenda, et toujours
 * relus avant d'apparaître. Le filtre par mois est dans le composant client
 * CalendrierClient.
 */

import SkyBackground from '@/components/SkyBackground';
import BackButton from '@/components/BackButton';
import HomeLogoLink from '@/components/HomeLogoLink';
import { getSeasonEvents, SEASON } from '@/lib/evenements';
import CalendrierClient from './CalendrierClient';

export const metadata = { title: 'Shows & meetings — Flight Hunter' };

/** Ordre chronologique ; un événement sans date se place en tête de son mois. */
function byDate(a, b) {
  return a.month - b.month || (a.start ?? '').localeCompare(b.start ?? '');
}

export default async function CalendrierPage() {
  const events = (await getSeasonEvents()).sort(byDate);

  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:max-w-3xl lg:pt-8">
      <SkyBackground />

      {/* Retour à gauche, logo vers l'accueil à droite */}
      <div className="flex items-center justify-between">
        <BackButton />
        <HomeLogoLink />
      </div>

      <header className="flex flex-col gap-0.5 pb-4.5">
        <h1 className="typo-title-lg text-ink">Shows &amp; meetings</h1>
        <p className="typo-body-sm text-ink-muted">Saison {SEASON}</p>
      </header>

      <CalendrierClient events={events} />

      <p className="typo-credit pt-6 text-ink-muted">
        Dates annoncées par les organisateurs ou repérées sur OpenAgenda, relues par l’équipe.
        Elles peuvent changer : consulte le site officiel avant de partir.
      </p>
    </main>
  );
}
