// app/page.js — accueil de Flight Hunter (Server Component)
//
// Façon Shazam (décision d'équipe du 10/12/2026) : le premier écran montre
// presque seulement le très gros bouton Scanner, au centre ; un appui ouvre
// directement l'appareil photo (/photo?camera=1). Le reste est plus bas.
//   1. logo et rond « Mon compte » (photo, avatar ou initiale : components/Avatar.js)
//   2. une ligne de pastilles : points, avions vus, place au classement (get_leaderboard)
//   3. le très gros bouton rond Scanner (components/ScanHero.js), seule action
//      principale de l'écran, et « Importer une photo » ; une flèche invite à
//      faire défiler
//   plus bas :
//   4. le menu : Classement et Ciel (le reste est dans la barre du bas)
//   5. le prochain meeting et son compte à rebours (lib/evenements.js)
//   6. « Derniers ajouts » : les 4 derniers avions vus en vrai
// La barre de navigation du bas est ajoutée par app/layout.js.
//
// Première visite (compte ou visiteur) : la présentation « Comment ça marche »
// (components/WelcomeIntro.js, 4 pages) remplace l'accueil jusqu'à
// « Commencer » ; un lien « Comment ça marche ? » en bas permet de la revoir.
//
// Visiteur sans compte : l'accueil présente l'appli (VisitorHome) et met en
// avant le même gros bouton rond (« Identifier », /photo marche sans compte), avec
// « Créer un compte » et « Se connecter » en dessous.
//
// La session et le Hangar se lisent dans un seul bloc <Suspense> (cookies,
// cacheComponents). Rien n'est affiché pendant cette lecture (très courte) :
// on ne sait pas encore s'il faut l'accueil d'un compte ou d'un visiteur.
// Si la lecture du Hangar échoue, l'accueil reste utilisable, sans compteurs.

import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { cookies } from 'next/headers';
import WelcomeIntro from '@/components/WelcomeIntro';
import { INTRO_COOKIE } from '@/lib/intro';
import SkyBackground from '@/components/SkyBackground';
import ScanHero from '@/components/ScanHero';
import { getUpcomingEvents } from '@/lib/evenements';
import LegalFooter from '@/components/LegalFooter';
import {
  SearchIcon, CalendarIcon, ChevronRightIcon, TrophyIcon, RadarIcon,
  CircleUserIcon, InfoIcon,
  ChevronDownIcon,
} from '@/components/icons';
import HangarTile from '@/components/HangarTile';
import { getCurrentUser, getMyProfile, getMyProfilePhotoUrl } from '@/lib/auth';
import Avatar from '@/components/Avatar';
import { getMyCaptures, signPhotoUrls } from '@/lib/captures';
import { createClient } from '@/lib/supabase/server';
import { capturePoints } from '@/lib/points';

const RECENT_COUNT = 4;
const numberFr = new Intl.NumberFormat('fr-FR');

/**
 * Données de l'accueil :
 *   - le pseudo (table profiles) ;
 *   - les avions vus en vrai, du plus récent au plus ancien, avec leur ligne
 *     du catalogue. Mêmes règles que le Hangar et get_leaderboard : seuls
 *     les avions vus en vrai et encore visibles dans le catalogue comptent.
 * `seen` vaut null si le Hangar n'a pas pu être lu : l'accueil reste
 * utilisable, sans compteurs. Visiteur sans compte : { visitor: true }.
 */
async function getHomeData() {
  const user = await getCurrentUser();
  if (!user) return { visitor: true };
  const [profile, photoUrl] = await Promise.all([
    getMyProfile(user.id).catch(() => null),
    getMyProfilePhotoUrl(),
  ]);
  // Rond « Mon compte » : sa photo (vue de lui seul), son avatar ou son initiale
  const me = { pseudo: profile?.username ?? null, avatar: profile?.avatar ?? null, photoUrl };

  try {
    const seenCaptures = (await getMyCaptures())
      .filter(capture => capture.status === 'seen')
      .sort((a, b) => b.seen_at.localeCompare(a.seen_at));

    const aircraftById = await getAircraftByIds(seenCaptures.map(capture => capture.aircraft_id));
    const seen = seenCaptures
      .map(capture => ({ capture, aircraft: aircraftById.get(capture.aircraft_id) }))
      .filter(item => item.aircraft?.visible);

    return { ...me, seen };
  } catch (error) {
    console.error(error);
    return { ...me, seen: null };
  }
}

/** Lignes du catalogue de ces avions (table aircraft, lecture publique). */
async function getAircraftByIds(ids) {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('aircraft')
    .select('id, name, manufacturer, rarity, visible')
    .in('id', ids);
  if (error) throw new Error(`Lecture du catalogue impossible : ${error.message}`);
  return new Map(data.map(aircraft => [aircraft.id, aircraft]));
}

/** Points : barème de lib/points.js appliqué à chaque avion vu en vrai (capturePoints). */
function totalPoints(seen) {
  return seen.reduce((total, { capture, aircraft }) => total + capturePoints(capture, aircraft.rarity), 0);
}

export default function Home() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:max-w-3xl lg:pt-8">
      <SkyBackground />

      {/* Pendant la lecture de la session : rien (compte ou visiteur ?) */}
      <Suspense fallback={null}>
        <HomeContent />
      </Suspense>

      {/* Liens légaux : mentions légales, confidentialité, CGU, contact */}
      <LegalFooter className="mt-auto pt-10" />
    </main>
  );
}

/**
 * Lit la session et le Hangar (cookies : forcément dans un <Suspense>),
 * puis affiche l'écran complet. Une seule lecture pour toute la page.
 */
async function HomeContent() {
  // connection() : ce bloc se calcule à chaque visite, jamais à l'avance.
  // Sans lui, Next essaie de le préparer avec les seuls cookies (« Partial
  // Prefetching ») et bute sur la vérification du jeton de session, qui lit
  // l'heure (erreur « blocking-prerender-current-time »).
  await connection();

  // Première visite : la présentation « Comment ça marche », puis « Commencer »
  // ouvre l'accueil (cookie posé par finishIntro, voir lib/intro.js)
  if (!(await cookies()).get(INTRO_COOKIE)) return <WelcomeIntro />;

  const { visitor, pseudo, avatar, photoUrl, seen } = await getHomeData();
  if (visitor) return <VisitorHome />;

  // Place au classement et prochain meeting, lus en même temps ; une panne
  // de l'un ou de l'autre n'empêche pas l'accueil de s'afficher.
  const [rank, nextEvent] = await Promise.all([
    seen?.length ? getMyRank(pseudo) : null,
    getUpcomingEvents().then(nextMeeting).catch(error => { console.error(error); return null; }),
  ]);

  if (!seen) return <HomeView pseudo={pseudo} avatar={avatar} photoUrl={photoUrl} nextEvent={nextEvent} />;

  const recent = seen.slice(0, RECENT_COUNT);
  // Adresses temporaires des photos de l'utilisateur, en un seul appel
  const photoUrls = await signPhotoUrls(recent.map(({ capture }) => capture.photo_path));

  return (
    <HomeView
      pseudo={pseudo}
      avatar={avatar}
      photoUrl={photoUrl}
      points={totalPoints(seen)}
      seenCount={seen.length}
      rank={rank}
      nextEvent={nextEvent}
      recent={recent.map(({ capture, aircraft }) => ({
        id: capture.id,
        aircraft,
        photoUrl: photoUrls.get(capture.photo_path) ?? null,
      }))}
    />
  );
}

/**
 * Place de l'utilisateur au classement (get_leaderboard, 100 premiers ; même
 * rang pour les ex aequo, comme sur /classement). null hors des 100 premiers
 * ou si le classement ne répond pas : la case affiche alors « — ».
 */
async function getMyRank(pseudo) {
  if (!pseudo) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('get_leaderboard', { max_rows: 100 });
    if (error) throw error;
    let rank = 0;
    for (const [index, row] of data.entries()) {
      if (index === 0 || row.score !== data[index - 1].score) rank = index + 1;
      if (row.username.toLowerCase() === pseudo.toLowerCase()) return rank;
    }
    return null;
  } catch (error) {
    console.error('Classement illisible :', error);
    return null;
  }
}

const MONTHS_SHORT = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];

/**
 * Le prochain meeting (même ordre que /calendrier) et son compte à rebours,
 * calculé à l'heure de Paris : « J-12 », « AUJ. » pendant le meeting, ou le
 * mois seul quand les dates ne sont pas encore annoncées.
 */
function nextMeeting(events) {
  const sorted = [...events].sort(
    (a, b) => a.season - b.season || a.month - b.month || (a.start ?? '').localeCompare(b.start ?? ''),
  );
  const event = sorted[0];
  if (!event) return null;

  const month = MONTHS_SHORT[event.month - 1] ?? '';
  if (!event.start) return { ...event, countdown: month, dateLabel: String(event.season) };

  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const days = Math.round((Date.parse(event.start) - Date.parse(today)) / 86_400_000);
  const dateLabel = `${Number(event.start.slice(8, 10))} ${MONTHS_SHORT[Number(event.start.slice(5, 7)) - 1]}`;
  return { ...event, countdown: days > 0 ? `J-${days}` : 'AUJ.', dateLabel };
}

/**
 * L'écran d'accueil d'un compte (piste B de la maquette « Nouvel accueil ») :
 * logo et « Mon compte », « Bonjour pseudo », la bande de stats (points,
 * avions vus, classement), le gros bouton rond Scanner, le menu en icônes
 * rondes, le prochain meeting, puis les derniers ajouts. Sans données (Hangar
 * illisible) : pas de stats ni de derniers ajouts.
 */
function HomeView({ pseudo = null, avatar = null, photoUrl = null, points = null, seenCount = 0, rank = null, nextEvent = null, recent = null }) {
  return (
    <div className="flex flex-col gap-4.5">
      {/* Premier écran, façon Shazam (décision d'équipe du 10/12/2026) : à
          l'ouverture, on ne voit presque que le très gros bouton Scanner, au
          centre ; un appui ouvre l'appareil photo. Le reste de l'accueil est
          plus bas, en faisant défiler (ScrollHint). */}
      <section aria-label="Scanner un avion" className="flex min-h-[calc(100dvh-9.5rem)] flex-col lg:min-h-0">
        {/* Logo et « Mon compte » (sur ordinateur, il est dans la barre du haut) */}
        <header className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5 lg:hidden">
            <Image src="/logo-flight-hunter.png" alt="" width={52} height={30} />
            <span className="font-display text-xl font-bold text-ink uppercase">Flight Hunter</span>
          </span>
          <Link
            href="/compte"
            aria-label="Mon compte"
            title="Mon compte"
            className="-mr-1 flex h-11 w-11 items-center justify-center rounded-full text-brand-navy active:bg-brand-blue-soft lg:hidden"
          >
            {pseudo
              ? <Avatar photoUrl={photoUrl} avatar={avatar} username={pseudo} size={40} />
              : <CircleUserIcon className="h-8 w-8" />}
          </Link>
        </header>

        <h1 className="sr-only">{pseudo ? `Bonjour ${pseudo}` : 'Bonjour'}</h1>

        {/* Stats en une ligne discrète : chaque pastille mène à son écran */}
        {points !== null && (
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <StatChip href="/hangar" value={`${numberFr.format(points)} pts`} reward />
            <StatChip href="/hangar" value={`${numberFr.format(seenCount)} ${seenCount > 1 ? 'avions' : 'avion'}`} />
            <StatChip href="/classement" value={rank ? `${rank}e` : 'Pas classé'} />
          </div>
        )}

        {/* Le bouton, au centre de l'écran */}
        <div className="flex flex-1 items-center justify-center py-4">
          <ScanHero text="Appuie pour scanner un avion" />
        </div>

        <ScrollHint />
      </section>

      {/* Menu : seulement les écrans absents de la barre du bas (Hangar, Recherche
          et Calendrier y sont déjà ; le Hangar s'ouvre aussi par les points,
          le Calendrier par la carte « Prochain meeting ») */}
      <nav aria-label="Accès rapides" className="grid grid-cols-2 gap-3">
        <MenuIcon href="/classement" Icon={TrophyIcon} label="Classement" text="Ton rang" tone="reward" />
        <MenuIcon href="/ciel"       Icon={RadarIcon}  label="Le ciel" text="Avions autour de toi" />
      </nav>

      {nextEvent && <NextMeetingCard event={nextEvent} />}

      {recent && recent.length > 0 && <RecentCaptures recent={recent} />}

      <HowItWorksLink />
    </div>
  );
}

/** Une pastille de stat (points, avions vus, rang) sous le logo. reward : points en orange. */
function StatChip({ href, value, reward = false }) {
  return (
    <Link
      href={href}
      className={`gloss flex min-h-9 items-center rounded-full border border-line bg-surface-raised px-3.5 font-display
                  text-base font-bold ${reward ? 'text-reward-text' : 'text-ink'}`}
    >
      {value}
    </Link>
  );
}

/** Petite flèche en bas du premier écran : il y a la suite plus bas. */
function ScrollHint() {
  return (
    <p aria-hidden="true" className="flex flex-col items-center text-xs font-semibold text-ink-muted lg:hidden">
      Plus bas : classement, meetings, derniers avions
      <ChevronDownIcon className="h-5 w-5 motion-safe:animate-bounce" />
    </p>
  );
}

const MENU_TONES = {
  reward: 'bg-reward-soft text-reward-text border-line',
  blue: 'bg-surface-raised text-brand-blue border-line',
};

/** Une entrée du menu : icône dans un carré arrondi, le nom et une ligne d'explication à côté. */
function MenuIcon({ href, Icon, label, text, tone = 'blue' }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-lg border border-line bg-surface-raised p-3 btn-3d-light btn-fill"
    >
      <span className={`gloss flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border ${MENU_TONES[tone]}`}>
        <Icon className="h-6 w-6" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold text-ink">{label}</span>
        <span className="truncate text-[12px] text-ink-muted">{text}</span>
      </span>
    </Link>
  );
}

/** Le prochain meeting, avec son compte à rebours ; ouvre le Calendrier. */
function NextMeetingCard({ event }) {
  return (
    <Link
      href="/calendrier"
      className="flex items-center gap-3.5 rounded-lg border border-line bg-surface-raised px-4 py-3.5 btn-3d-light btn-fill"
    >
      <span className="flex h-15 w-14 shrink-0 flex-col items-center justify-center rounded-md bg-brand-navy text-on-brand">
        <span className="font-display text-2xl leading-6 font-bold">{event.countdown}</span>
        <span className="font-mono text-[10px]">{event.dateLabel}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-mono text-[11px] font-medium text-ink-muted uppercase">Prochain meeting</span>
        <span className="truncate font-bold text-ink">{event.name}</span>
        {event.place && <span className="truncate text-[13px] text-ink-muted">{event.place}</span>}
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-ink-muted" />
    </Link>
  );
}

/**
 * Accueil d'un visiteur sans compte : ce qu'est l'appli, « Identifier un
 * avion » en action principale (sans compte), puis créer un compte ou se
 * connecter, et les écrans ouverts à tous (recherche, calendrier).
 */
function VisitorHome() {
  return (
    <>
      {/* Premier écran, façon Shazam : le gros bouton au centre, le reste plus bas */}
      <section aria-label="Identifier un avion" className="flex min-h-[calc(100dvh-9.5rem)] flex-col lg:min-h-0">
        <header className="flex items-center gap-2.5 lg:hidden">
          <Image src="/logo-flight-hunter.png" alt="" width={55} height={30} />
          <span className="font-display text-[22px] font-bold text-ink uppercase">Flight Hunter</span>
        </header>
        <h1 className="typo-title-lg pt-3 text-center text-ink">Quel est cet avion ?</h1>

        <div className="flex flex-1 items-center justify-center py-4">
          <ScanHero label="Identifier" text="Appuie et prends l’avion en photo" />
        </div>

        <ScrollHint />
      </section>

      <p className="typo-body pt-2 text-ink-muted">
        Flight Hunter reconnaît l’avion et te montre sa fiche, sans compte. Avec un compte, chaque avion
        vu en vrai rejoint ton Hangar et te rapporte des points et des badges.
      </p>

      <div className="flex flex-col items-center gap-1 pt-4">
        <Link
          href="/inscription?suivant=%2F"
          className="typo-label flex h-13.5 w-full items-center justify-center rounded-md border-[1.5px] border-line
                     bg-surface-raised px-5 text-ink btn-gloss-light"
        >
          Créer un compte
        </Link>
        <Link href="/connexion?suivant=%2F" className="flex min-h-11 items-center justify-center text-sm font-semibold text-brand-blue">
          J’ai déjà un compte
        </Link>
      </div>

      <nav aria-label="Ouvert à tous" className="flex flex-col gap-3 pt-4 lg:grid lg:grid-cols-2">
        <ActionCard href="/recherche"  Icon={SearchIcon}   title="Rechercher par type"  text="Fiches, constructeurs, caractéristiques" />
        <ActionCard href="/calendrier" Icon={CalendarIcon} title="Calendrier des shows" text="Meetings et shows aériens à venir" />
      </nav>

      <HowItWorksLink />
    </>
  );
}

/** Lien pour revoir la présentation de l'appli (app/bienvenue). */
function HowItWorksLink() {
  return (
    <Link
      href="/bienvenue"
      className="mx-auto mt-6 flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-blue"
    >
      <InfoIcon className="h-4.5 w-4.5" />
      Comment ça marche ?
    </Link>
  );
}

function ActionCard({ href, Icon, title, text, className = '' }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3.5 rounded-lg border border-line bg-surface-raised
                  px-[18px] py-4 btn-3d-light btn-fill ${className}`}
    >
      <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md bg-brand-blue-soft text-brand-blue">
        <Icon className="h-[22px] w-[22px]" />
      </span>
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-[17px] font-bold text-ink">{title}</span>
        <span className="typo-body-sm text-ink-muted">{text}</span>
      </span>
      <ChevronRightIcon className="h-5 w-5 text-ink-muted" />
    </Link>
  );
}

/** « Derniers ajouts » : du plus récent au plus ancien, chaque vignette ouvre la carte. */
function RecentCaptures({ recent }) {
  return (
    <section aria-labelledby="derniers-ajouts" className="flex flex-col gap-3 pt-6">
      <div className="flex items-baseline justify-between">
        <h2 id="derniers-ajouts" className="typo-title-md text-ink">Derniers ajouts</h2>
        {recent.length > 0 && (
          <Link href="/hangar" className="text-sm font-semibold text-brand-blue-strong">Tout voir</Link>
        )}
      </div>

      {recent.length === 0 ? (
        <p className="typo-body-sm rounded-lg border-[1.5px] border-dashed border-line px-4 py-5 text-center text-ink-muted">
          Ton premier avion vu en vrai apparaîtra ici, avec ses points.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {recent.map(({ id, aircraft, photoUrl }) => (
            <li key={id}>
              <HangarTile aircraft={aircraft} photoUrl={photoUrl} mode="seen" href={`/hangar/carte/${aircraft.id}`} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
