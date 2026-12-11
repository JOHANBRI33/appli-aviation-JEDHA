'use client';

/**
 * components/WelcomeIntro.js
 *
 * Présentation de l'appli (« Comment ça marche »), montrée à la première
 * visite de l'accueil et sur /bienvenue : 4 étapes, chacune avec un petit
 * téléphone qui montre l'écran de l'appli en action (components/IntroScreens.js)
 * et un court texte. Décision d'équipe du 10/12/2026 : du texte comme la
 * première version, avec des vues d'écran animées comme une petite vidéo.
 *
 * Comme une « story » : les étapes défilent seules (barres de progression en
 * haut, une étape toutes les STEP_MS), on peut aussi glisser du doigt,
 * toucher les points ou « Suivant ». Garder le doigt appuyé sur le téléphone
 * met en pause. Si l'utilisateur a demandé moins d'animations, rien ne défile
 * seul et les écrans restent fixes.
 *
 * « Commencer » et « Passer » sont des boutons de formulaire qui appellent la
 * Server Action finishIntro (cookie, puis retour à l'accueil) : ils marchent
 * même avant le chargement du JavaScript.
 */

import { useRef, useState } from 'react';
import Image from 'next/image';
import { finishIntro } from '@/app/bienvenue/actions';
import { SLOGAN } from '@/lib/intro';
import { usePrefersReducedMotion } from '@/lib/reduced-motion';
import { PhoneFrame, PhotoCredit, ScanScreen, ResultScreen, HangarScreen, PassionScreen } from '@/components/IntroScreens';

// Durée d'une étape quand elles défilent seules (les écrans s'animent en 3 s environ)
const STEP_MS = 5500;

const STEPS = [
  {
    title: 'Photographie un avion',
    text: 'Au meeting, au bord des pistes ou quand il passe au-dessus de toi. Une photo de ta galerie marche aussi.',
    Screen: ScanScreen,
    photo: true,
  },
  {
    title: 'L’IA le reconnaît',
    text: 'En quelques secondes : son nom, son histoire et ses caractéristiques. Si elle hésite, elle te le dit.',
    Screen: ResultScreen,
    photo: true,
  },
  {
    title: 'Collectionne-le',
    text: 'Chaque avion vu en vrai rejoint ton Hangar et te rapporte des points. Plus il est rare, plus il vaut cher : de Bronze à Légendaire.',
    Screen: HangarScreen,
    photo: true,
  },
  {
    title: 'Vis ta passion',
    text: 'Grimpe dans le classement, trouve les prochains meetings et regarde les avions qui volent autour de toi.',
    Screen: PassionScreen,
  },
];

export default function WelcomeIntro() {
  const trackRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  // Défilement automatique : coupé si moins d'animations, ou dès que
  // l'utilisateur change lui-même d'étape (il lit à son rythme)
  const [autoplayWanted, setAutoplay] = useState(true);
  // Sur le serveur : défilement prévu, comme avant
  const reducedMotion = usePrefersReducedMotion(false);
  const autoplay = autoplayWanted && !reducedMotion;
  const isLast = index === STEPS.length - 1;

  // Étape affichée = position du ruban / largeur d'une étape
  function handleScroll() {
    const track = trackRef.current;
    if (!track) return;
    setIndex(Math.round(track.scrollLeft / track.clientWidth));
  }

  function goTo(next) {
    const track = trackRef.current;
    if (!track) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: next * track.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  // Fin de la barre de progression de l'étape : étape suivante (on s'arrête à la dernière)
  function handleProgressEnd() {
    if (autoplay && !isLast) goTo(index + 1);
  }

  // Un geste de l'utilisateur (doigt, points, Suivant) arrête le défilement automatique
  function stopAutoplay() {
    setAutoplay(false);
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* Logo et « Passer » */}
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2.5">
          <Image src="/logo-flight-hunter.png" alt="" width={48} height={26} />
          <span className="font-display text-xl font-bold text-ink uppercase">Flight Hunter</span>
        </span>
        {!isLast && (
          <form action={finishIntro}>
            <button type="submit" className="flex min-h-11 items-center px-2 text-sm font-semibold text-brand-blue">
              Passer
            </button>
          </form>
        )}
      </div>

      <h1 className="pb-2 text-center font-display text-lg font-bold tracking-wide text-brand-blue uppercase">{SLOGAN}</h1>

      {/* Barres de progression, comme une « story » : remplies avant, en cours, vides après */}
      <div className="flex gap-1.5 pb-3" aria-hidden="true">
        {STEPS.map((step, i) => (
          <span key={step.title} className="h-1 flex-1 overflow-hidden rounded-full bg-line">
            <span
              key={`${i}-${index}-${autoplay}`}
              onAnimationEnd={i === index ? handleProgressEnd : undefined}
              className={`block h-full origin-left bg-brand-blue
                          ${i < index ? '' : i > index ? 'scale-x-0' : autoplay ? 'animate-intro-progress' : ''}`}
              style={i === index && autoplay ? { animationDuration: `${STEP_MS}ms`, animationPlayState: paused ? 'paused' : 'running' } : undefined}
            />
          </span>
        ))}
      </div>

      {/* Ruban des étapes : glisser du doigt, une étape à la fois */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onTouchStart={stopAutoplay}
        onWheel={stopAutoplay}
        className="-mx-6 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {STEPS.map(({ title, text, Screen, photo }, i) => (
          <section
            key={title}
            aria-label={`Étape ${i + 1} sur ${STEPS.length}`}
            aria-hidden={i !== index}
            className="flex w-full shrink-0 snap-center flex-col items-center gap-2 px-6 text-center"
          >
            {/* Doigt appuyé sur le téléphone : pause */}
            <div
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerLeave={() => setPaused(false)}
            >
              <PhoneFrame paused={paused}>
                {/* La clé change à chaque arrivée sur l'étape : l'écran rejoue depuis le début */}
                <Screen key={i === index ? `actif-${index}` : 'repos'} playing={i === index} />
              </PhoneFrame>
            </div>
            {/* Crédit de la vraie photo d'avion montrée dans le téléphone */}
            {photo && <PhotoCredit />}
            <div className="flex flex-col gap-1.5 pt-1">
              <p className="typo-data text-brand-blue">Étape {i + 1}</p>
              <h2 className="typo-title-lg text-ink">{title}</h2>
              <p className="typo-body text-ink-muted">{text}</p>
            </div>
          </section>
        ))}
      </div>

      {/* Points : étape affichée, et raccourcis vers chaque étape */}
      <div className="flex justify-center gap-1 pt-2">
        {STEPS.map((step, i) => (
          <button
            key={step.title}
            type="button"
            onClick={() => { stopAutoplay(); goTo(i); }}
            aria-label={`Aller à l’étape ${i + 1}`}
            aria-current={i === index ? 'step' : undefined}
            className="flex h-11 w-7 items-center justify-center"
          >
            <span className={`h-2 rounded-full transition-all motion-reduce:transition-none ${i === index ? 'w-6 bg-brand-blue' : 'w-2 bg-line'}`} />
          </button>
        ))}
      </div>

      {/* Suivant, puis Commencer sur la dernière étape */}
      <div className="mt-auto pt-2">
        {isLast ? (
          <form action={finishIntro}>
            <button
              type="submit"
              className="typo-label flex h-13.5 w-full items-center justify-center rounded-md bg-brand-blue px-5
                         text-on-brand active:bg-brand-blue-strong btn-3d btn-shine"
            >
              Commencer
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => { stopAutoplay(); goTo(index + 1); }}
            className="typo-label flex h-13.5 w-full items-center justify-center rounded-md bg-brand-blue px-5
                       text-on-brand active:bg-brand-blue-strong btn-3d"
          >
            Suivant
          </button>
        )}
      </div>
    </div>
  );
}
