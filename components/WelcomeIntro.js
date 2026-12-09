/**
 * components/WelcomeIntro.js
 *
 * Présentation de l'appli, montrée à la première visite de l'accueil (et
 * sur /bienvenue) : le slogan, une petite animation dessinée qui raconte le
 * jeu (components/IntroAnimation.js : au meeting, photo d'un avion qui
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
      <span className="flex items-center gap-2.5 pb-4">
        <Image src="/logo-flight-hunter.png" alt="" width={55} height={30} />
        <span className="font-display text-[22px] font-bold text-ink uppercase">Flight Hunter</span>
      </span>

      <header className="flex flex-col gap-1.5 pb-4">
        <h1 className="typo-title-lg text-ink">{SLOGAN}</h1>
        <p className="typo-body text-ink-muted">
          Photographie un avion : l&apos;appli le reconnaît et l&apos;ajoute à ta collection.
        </p>
      </header>

      <IntroAnimation />

      <form action={finishIntro} className="mt-auto pt-6">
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
