'use client';

/**
 * components/WelcomeIntro.js
 *
 * Présentation de l'appli, montrée à la première visite de l'accueil (et
 * sur /bienvenue) : 4 pages qu'on fait glisser du doigt, ou qu'on fait
 * défiler avec « Suivant ». La dernière se termine par « Commencer », qui
 * ouvre l'accueil ; « Passer », en haut, y va tout de suite.
 *
 * Défilement : un ruban horizontal en CSS (scroll-snap), sans bibliothèque.
 * La page affichée est calculée à partir de la position du ruban.
 *
 * « Commencer » et « Passer » sont des boutons de formulaire qui appellent
 * la Server Action finishIntro (cookie, puis retour à l'accueil) : ils
 * marchent même avant le chargement du JavaScript.
 */

import { useRef, useState } from 'react';
import Image from 'next/image';
import { finishIntro } from '@/app/bienvenue/actions';
import RarityBadge from '@/components/RarityBadge';
import { CameraIcon, RadarIcon, CalendarIcon, TrophyIcon, WarehouseIcon } from '@/components/icons';

const SLIDES = [
  {
    title: 'Photographie un avion',
    text: 'Au meeting, au bord des pistes ou quand il passe au-dessus de toi. Une photo de ta galerie marche aussi.',
    visual: <BigIcon Icon={CameraIcon} />,
  },
  {
    title: 'L’IA le reconnaît',
    text: 'En quelques secondes : son nom, son histoire et ses caractéristiques. Si elle hésite, elle te le dit.',
    visual: <BigIcon Icon={RadarIcon} />,
  },
  {
    title: 'Collectionne-le',
    text: 'Chaque avion vu en vrai rejoint ton Hangar et te rapporte des points. Plus il est rare, plus il vaut cher : de Bronze à Légendaire.',
    visual: (
      <div className="flex items-end justify-center gap-1">
        {[1, 2, 3, 4, 5].map(rarity => (
          <RarityBadge key={rarity} rarity={rarity} width={58} decorative />
        ))}
      </div>
    ),
  },
  {
    title: 'Vis ta passion',
    text: 'Grimpe dans le classement, trouve les prochains meetings et regarde les avions qui volent autour de toi.',
    visual: (
      <div className="flex justify-center gap-3">
        {[TrophyIcon, CalendarIcon, WarehouseIcon].map((Icon, i) => (
          <span key={i} className="flex h-16 w-16 items-center justify-center rounded-lg bg-brand-blue-soft text-brand-blue">
            <Icon className="h-8 w-8" />
          </span>
        ))}
      </div>
    ),
  },
];

/** Grande pastille ronde avec une icône, en tête d'une page. */
function BigIcon({ Icon }) {
  return (
    <span className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-brand-blue text-on-brand">
      <Icon className="h-14 w-14" strokeWidth={1.6} />
    </span>
  );
}

export default function WelcomeIntro() {
  const trackRef = useRef(null);
  const [index, setIndex] = useState(0);
  const isLast = index === SLIDES.length - 1;

  // Page affichée = position du ruban / largeur d'une page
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

  return (
    <div className="flex flex-1 flex-col">
      {/* Logo et « Passer » */}
      <div className="flex items-center justify-between pb-4">
        <span className="flex items-center gap-2.5">
          <Image src="/logo-flight-hunter.png" alt="" width={55} height={30} />
          <span className="font-display text-[22px] font-bold text-ink uppercase">Flight Hunter</span>
        </span>
        {!isLast && (
          <form action={finishIntro}>
            <button type="submit" className="flex min-h-11 items-center px-2 text-sm font-semibold text-brand-blue">
              Passer
            </button>
          </form>
        )}
      </div>

      <h1 className="sr-only">Comment ça marche</h1>

      {/* Ruban des pages : glisser du doigt, une page à la fois */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="-mx-6 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SLIDES.map((slide, i) => (
          <section
            key={slide.title}
            aria-label={`Étape ${i + 1} sur ${SLIDES.length}`}
            aria-hidden={i !== index}
            className="flex w-full shrink-0 snap-center flex-col items-center gap-6 px-6 pt-6 text-center"
          >
            <div className="flex min-h-32 items-center">{slide.visual}</div>
            <div className="flex flex-col gap-2.5">
              <p className="typo-data text-brand-blue">Étape {i + 1}</p>
              <h2 className="typo-title-lg text-ink">{slide.title}</h2>
              <p className="typo-body-lg text-ink-muted">{slide.text}</p>
            </div>
          </section>
        ))}
      </div>

      {/* Points : page affichée, et raccourcis vers chaque page */}
      <div className="flex justify-center gap-1 pt-6">
        {SLIDES.map((slide, i) => (
          <button
            key={slide.title}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`Aller à l’étape ${i + 1}`}
            aria-current={i === index ? 'step' : undefined}
            className="flex h-11 w-7 items-center justify-center"
          >
            <span className={`h-2 rounded-full transition-all motion-reduce:transition-none ${i === index ? 'w-6 bg-brand-blue' : 'w-2 bg-line'}`} />
          </button>
        ))}
      </div>

      {/* Suivant, puis Commencer sur la dernière page */}
      <div className="mt-auto pt-6">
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
            onClick={() => goTo(index + 1)}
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
