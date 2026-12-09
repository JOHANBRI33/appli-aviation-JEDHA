/**
 * components/WelcomeIntro.js
 *
 * Présentation de l'appli, montrée à la première visite de l'accueil (et
 * sur /bienvenue), sur un seul écran sans défilement : une petite animation
 * dessinée (le slogan sur la banderole d'un avion) qui raconte le jeu (components/IntroAnimation.js : au meeting, photo d'un avion qui
 * rejoint le Hangar et rapporte des points), puis « Commencer », qui ouvre
 * l'accueil.
 *
 * « Commencer » est un bouton de formulaire qui appelle la Server Action
 * finishIntro (cookie, puis retour à l'accueil) : il marche même avant le
 * chargement du JavaScript.
 */

import Image from 'next/image';
import { finishIntro } from '@/app/bienvenue/actions';
import IntroAnimation from '@/components/IntroAnimation';
import { SLOGAN } from '@/lib/intro';

export default function WelcomeIntro() {
  return (
    <div className="flex flex-1 flex-col">
      <span className="flex items-center gap-2.5 pb-2">
        <Image src="/logo-flight-hunter.png" alt="" width={48} height={26} />
        <span className="font-display text-xl font-bold text-ink uppercase">Flight Hunter</span>
      </span>

      {/* Le slogan est écrit sur la banderole de l'animation */}
      <h1 className="sr-only">{SLOGAN}</h1>

      <IntroAnimation slogan={SLOGAN} />

      <form action={finishIntro} className="pt-3">
        <button
          type="submit"
          className="typo-label flex h-13.5 w-full items-center justify-center rounded-md bg-brand-blue px-5
                     text-on-brand active:bg-brand-blue-strong btn-3d btn-shine"
        >
          Commencer
        </button>
      </form>
    </div>
  );
}
