// app/page.js — accueil de Flight Hunter (Server Component)
//
// Accueil épuré (décisions d'équipe du 10/12/2026) : l'accueil ne montre que
// l'essentiel, sur un seul écran :
//   1. le logo et le rond « Mon compte » (photo, avatar ou initiale :
//      components/Avatar.js ; icône vers la connexion pour un visiteur) ;
//   2. au centre, le très gros bouton rond Scanner (components/ScanHero.js),
//      qui ouvre directement l'appareil photo (/photo?camera=1), et
//      « Importer une photo » ;
//   3. le bouton « Comment ça marche ? », qui rouvre la présentation.
// Tout le reste est dans la barre du bas (app/layout.js) : Hangar, Classement,
// Ciel, Recherche, Calendrier. Les liens légaux restent en bas de la page.
//
// Première visite (compte ou visiteur) : la présentation « Comment ça marche »
// (components/WelcomeIntro.js, 4 étapes avec écrans animés) remplace l'accueil
// jusqu'à « Commencer ».
//
// Visiteur sans compte : le même écran, avec « Identifier » : /photo demande la
// connexion (depuis le 10/12/2026), puis revient à l'appareil photo ; la page
// de connexion propose aussi de créer un compte.
//
// La session se lit dans un bloc <Suspense> (cookies, cacheComponents). Rien
// n'est affiché pendant cette lecture (très courte) : on ne sait pas encore
// s'il faut l'accueil d'un compte ou d'un visiteur.

import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { cookies } from 'next/headers';
import WelcomeIntro from '@/components/WelcomeIntro';
import { INTRO_COOKIE } from '@/lib/intro';
import SkyBackground from '@/components/SkyBackground';
import ScanHero from '@/components/ScanHero';
import LegalFooter from '@/components/LegalFooter';
import { CircleUserIcon, InfoIcon } from '@/components/icons';
import { getCurrentUser, getMyProfile, getMyProfilePhotoUrl } from '@/lib/auth';
import Avatar from '@/components/Avatar';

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

/** Lit la session (cookies : forcément dans un <Suspense>), puis affiche l'écran. */
async function HomeContent() {
  // connection() : ce bloc se calcule à chaque visite, jamais à l'avance.
  // Sans lui, Next essaie de le préparer avec les seuls cookies (« Partial
  // Prefetching ») et bute sur la vérification du jeton de session, qui lit
  // l'heure (erreur « blocking-prerender-current-time »).
  await connection();

  // Première visite : la présentation « Comment ça marche », puis « Commencer »
  // ouvre l'accueil (cookie posé par finishIntro, voir lib/intro.js)
  if (!(await cookies()).get(INTRO_COOKIE)) return <WelcomeIntro />;

  const user = await getCurrentUser();
  if (!user) return <HomeView />;

  // Rond « Mon compte » : sa photo (vue de lui seul), son avatar ou son initiale
  const [profile, photoUrl] = await Promise.all([
    getMyProfile(user.id).catch(() => null),
    getMyProfilePhotoUrl(),
  ]);
  return <HomeView account={{ pseudo: profile?.username ?? null, avatar: profile?.avatar ?? null, photoUrl }} />;
}

/**
 * L'écran d'accueil. account : { pseudo, avatar, photoUrl } pour un compte,
 * absent pour un visiteur (bouton « Identifier », rond vers la connexion).
 */
function HomeView({ account = null }) {
  return (
    <section
      aria-label={account ? 'Scanner un avion' : 'Identifier un avion'}
      className="flex min-h-[calc(100dvh-9.5rem)] flex-col lg:min-h-0"
    >
      {/* Logo et « Mon compte » (sur ordinateur, il est dans la barre du haut) */}
      <header className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5 lg:hidden">
          <Image src="/logo-flight-hunter.png" alt="" width={52} height={30} />
          <span className="font-display text-xl font-bold text-ink uppercase">Flight Hunter</span>
        </span>
        <Link
          href={account ? '/compte' : '/connexion?suivant=%2F'}
          aria-label={account ? 'Mon compte' : 'Se connecter'}
          title={account ? 'Mon compte' : 'Se connecter'}
          className="-mr-1 flex h-11 w-11 items-center justify-center rounded-full text-brand-navy active:bg-brand-blue-soft lg:hidden"
        >
          {account?.pseudo
            ? <Avatar photoUrl={account.photoUrl} avatar={account.avatar} username={account.pseudo} size={40} />
            : <CircleUserIcon className="h-8 w-8" />}
        </Link>
      </header>

      <h1 className={account ? 'sr-only' : 'typo-title-lg pt-3 text-center text-ink'}>
        {account ? `Bonjour ${account.pseudo ?? ''}`.trim() : 'Quel est cet avion ?'}
      </h1>

      {/* Le bouton, au centre de l'écran */}
      <div className="flex flex-1 items-center justify-center py-4">
        {account
          ? <ScanHero text="Appuie pour scanner un avion" />
          : <ScanHero label="Identifier" text="Connecte-toi et prends un avion en photo" />}
      </div>

      <HowItWorksButton />
    </section>
  );
}

/** Bouton pour revoir la présentation de l'appli (app/bienvenue). */
function HowItWorksButton() {
  return (
    <Link
      href="/bienvenue"
      className="typo-label mx-auto flex h-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-line
                 bg-surface-raised px-6 text-brand-blue btn-gloss-light"
    >
      <InfoIcon className="h-5 w-5" />
      Comment ça marche ?
    </Link>
  );
}
