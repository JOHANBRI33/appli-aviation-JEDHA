// app/page.js — accueil de Flight Hunter (Server Component)
//
// Maquette : écran « 02 · Accueil » du Figma « Écrans MVP ».
//   1. en-tête : « Bonjour <pseudo> », la pastille de points et le bouton
//      rond « Mon compte » (photo, avatar ou initiale : components/Avatar.js)
//   2. les 4 entrées de l'appli sous forme de cartes. Scanner est la seule
//      en bleu, c'est l'action principale. Sous « Mon Hangar », les vrais
//      compteurs (« 12 avions · 3 badges »)
//   3. « Derniers ajouts » : les 4 derniers avions vus en vrai
// La barre de navigation du bas est ajoutée par app/layout.js.
//
// Visiteur sans compte : l'accueil présente l'appli (VisitorHome) et met en
// avant « Identifier un avion » (/photo marche sans compte), avec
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
import SkyBackground from '@/components/SkyBackground';
import LegalFooter from '@/components/LegalFooter';
import {
  CameraIcon, WarehouseIcon, SearchIcon, CalendarIcon, ChevronRightIcon, TrophyIcon, RadarIcon,
  CircleUserIcon, PlaneIcon, AwardIcon,
} from '@/components/icons';
import HangarTile from '@/components/HangarTile';
import { getCurrentUser, getMyProfile, getMyProfilePhotoUrl } from '@/lib/auth';
import Avatar from '@/components/Avatar';
import { getMyCaptures, signPhotoUrls } from '@/lib/captures';
import { createClient } from '@/lib/supabase/server';
import { capturePoints, earnsPoints } from '@/lib/points';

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

/**
 * Niveaux de badge obtenus : raretés différentes parmi les avions vus (0 à 5),
 * sans les avions à 0 point (choisis hors des candidats de Gemini, earnsPoints).
 */
function badgesEarned(seen) {
  return new Set(
    seen.filter(({ capture }) => earnsPoints(capture)).map(({ aircraft }) => aircraft.rarity).filter(Boolean),
  ).size;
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
  const { visitor, pseudo, avatar, photoUrl, seen } = await getHomeData();
  if (visitor) return <VisitorHome />;
  if (!seen) return <HomeView pseudo={pseudo} avatar={avatar} photoUrl={photoUrl} />;

  const recent = seen.slice(0, RECENT_COUNT);
  // Adresses temporaires des photos de l'utilisateur, en un seul appel
  const photoUrls = await signPhotoUrls(recent.map(({ capture }) => capture.photo_path));

  return (
    <HomeView
      pseudo={pseudo}
      avatar={avatar}
      photoUrl={photoUrl}
      points={totalPoints(seen)}
      hangarText={hangarSummary(seen)}
      recent={recent.map(({ capture, aircraft }) => ({
        id: capture.id,
        aircraft,
        photoUrl: photoUrls.get(capture.photo_path) ?? null,
      }))}
    />
  );
}

/** Sous-titre de la carte « Mon Hangar » : « 12 avions · 3 badges ». */
function hangarSummary(seen) {
  if (seen.length === 0) return 'Aucun avion vu pour l’instant';
  const planes = seen.length;
  const badges = badgesEarned(seen);
  return `${planes} avion${planes > 1 ? 's' : ''} · ${badges} badge${badges > 1 ? 's' : ''}`;
}

/**
 * L'écran d'accueil. Sans données (pendant le chargement, ou si le Hangar
 * est illisible) : pas de pseudo, pas de points, pas de derniers ajouts.
 */
function HomeView({ pseudo = null, avatar = null, photoUrl = null, points = null, hangarText = 'Ta collection d’avions', recent = null }) {
  return (
    <>
      {/* En-tête : pseudo et pastille de points */}
      <header className="flex items-start justify-between gap-3 pb-5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="typo-title-lg truncate text-ink">{pseudo ? `Bonjour ${pseudo}` : 'Bonjour'}</h1>
          <p className="text-sm text-ink-muted">Prêt pour le prochain meeting ?</p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {points !== null && (
            <Link
              href="/hangar"
              className="flex shrink-0 items-baseline gap-1 rounded-full bg-reward-soft px-3 py-1.5 text-reward-text"
            >
              <span className="font-mono text-sm font-bold">{numberFr.format(points)}</span>
              <span className="font-mono text-xs font-medium">pts</span>
              <span className="sr-only">au total, voir mon Hangar</span>
            </Link>
          )}
          {/* Mon compte (sur ordinateur, il est dans la barre du haut) */}
          <Link
            href="/compte"
            aria-label="Mon compte"
            title="Mon compte"
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-brand-navy
                       active:bg-brand-blue-soft lg:hidden"
          >
            {pseudo
              ? <Avatar photoUrl={photoUrl} avatar={avatar} username={pseudo} size={36} />
              : <CircleUserIcon className="h-7 w-7" />}
          </Link>
        </div>
      </header>

      <nav aria-label="Accès rapides" className="flex flex-col gap-3 lg:grid lg:grid-cols-2">
        {/* Carte principale : Scanner un avion */}
        <Link
          href="/photo"
          className="flex items-center gap-3.5 rounded-lg bg-brand-blue px-[18px] py-[22px]
                     text-on-brand active:bg-brand-blue-strong lg:col-span-2 btn-3d btn-shine btn-icon-move"
        >
          <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-md bg-brand-blue-strong">
            <span data-move="tilt" className="inline-flex"><CameraIcon className="h-[26px] w-[26px]" /></span>
          </span>
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-xl font-bold">Scanner un avion</span>
            <span className="typo-body-sm opacity-90">Prends-le en photo ou importe celle de ton appareil</span>
          </span>
          <span data-move="forward" className="inline-flex"><ChevronRightIcon className="h-5 w-5" /></span>
        </Link>

        <ActionCard href="/hangar"     Icon={WarehouseIcon} title="Mon Hangar"           text={hangarText} />
        <ActionCard href="/recherche"  Icon={SearchIcon}    title="Rechercher par type"  text="Fiches, constructeurs, caractéristiques" />
        <ActionCard href="/calendrier" Icon={CalendarIcon}  title="Calendrier des shows" text="Meetings et shows aériens à venir" />
        <ActionCard href="/classement" Icon={TrophyIcon}    title="Classement"           text="Ta place parmi les chasseurs d’avions" />
        {/* 5e carte : sur toute la largeur de la grille de l'ordinateur */}
        <ActionCard href="/ciel"       Icon={RadarIcon}     title="Le ciel autour de moi" text="Les avions en vol à 50 km, en direct" className="lg:col-span-2" />
      </nav>

      {recent && <RecentCaptures recent={recent} />}
    </>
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
      <header className="flex flex-col gap-4 pb-6">
        <span className="flex items-center gap-2.5 lg:hidden">
          <Image src="/logo-flight-hunter.png" alt="" width={55} height={30} />
          <span className="font-display text-[22px] font-bold text-ink uppercase">Flight Hunter</span>
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="typo-title-lg text-ink">Quel est cet avion ?</h1>
          <p className="typo-body text-ink-muted">
            Prends un avion en photo : Flight Hunter le reconnaît et te montre sa fiche. Avec un compte,
            chaque avion vu en vrai rejoint ton Hangar et te rapporte des points et des badges.
          </p>
        </div>
      </header>

      {/* Action principale : sans compte */}
      <Link
        href="/photo"
        className="flex items-center gap-3.5 rounded-lg bg-brand-blue px-[18px] py-[22px]
                   text-on-brand active:bg-brand-blue-strong btn-3d btn-shine btn-icon-move"
      >
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-md bg-brand-blue-strong">
          <span data-move="tilt" className="inline-flex"><CameraIcon className="h-[26px] w-[26px]" /></span>
        </span>
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-xl font-bold">Identifier un avion</span>
          <span className="typo-body-sm opacity-90">Sans compte : prends-le en photo ou importe la tienne</span>
        </span>
        <span data-move="forward" className="inline-flex"><ChevronRightIcon className="h-5 w-5" /></span>
      </Link>

      <section aria-labelledby="comment-ca-marche" className="flex flex-col gap-3 pt-6">
        <h2 id="comment-ca-marche" className="typo-title-md text-ink">Comment ça marche</h2>
        <ol className="flex flex-col gap-3 lg:grid lg:grid-cols-3">
          <Step number={1} Icon={CameraIcon} title="Photographie" text="Au meeting, au bord des pistes ou dans le ciel." />
          <Step number={2} Icon={PlaneIcon}  title="Découvre sa fiche" text="Son nom, son histoire et ses caractéristiques." />
          <Step number={3} Icon={AwardIcon}  title="Collectionne" text="Avec un compte : ton Hangar, des points et des badges, de Bronze à Légendaire." />
        </ol>
      </section>

      <div className="flex flex-col items-center gap-1 pt-6">
        <Link
          href="/inscription?suivant=%2F"
          className="typo-label flex h-13.5 w-full items-center justify-center rounded-md border-[1.5px] border-line
                     bg-surface-raised px-5 text-ink btn-3d-light btn-fill"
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
    </>
  );
}

function Step({ number, Icon, title, text }) {
  return (
    <li className="flex items-start gap-3.5 rounded-lg border border-line bg-surface-raised p-4">
      <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md bg-brand-blue-soft text-brand-blue">
        <Icon className="h-[22px] w-[22px]" />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="typo-data text-ink-muted">Étape {number}</span>
        <span className="text-[17px] font-bold text-ink">{title}</span>
        <span className="typo-body-sm text-ink-muted">{text}</span>
      </span>
    </li>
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
