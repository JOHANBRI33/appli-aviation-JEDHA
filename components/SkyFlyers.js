'use client';

/**
 * components/SkyFlyers.js
 *
 * Avions et oiseaux qui traversent le fond ciel (SkyBackground), un seul à la
 * fois, chacun son tour :
 *   avion à hélice → avion de ligne → avion militaire → Flyer des frères
 *   Wright → volée d'oiseaux → et on recommence.
 *
 * Dessins en silhouettes simples, dans le style des nuages, en bleu nuit très
 * pâle : c'est un décor, il ne doit pas gêner la lecture.
 *
 * Fonctionnement :
 *   - après une courte attente, on affiche l'appareil suivant ; l'animation
 *     CSS sky-cross le fait traverser l'écran de gauche à droite ;
 *   - à la fin de la traversée (événement animationend), on le retire, on
 *     attend PAUSE_MS, puis on passe au suivant ;
 *   - la variable nextIndex est gardée en dehors du composant : quand on
 *     change d'écran, on reprend la suite au lieu de revoir l'avion à hélice.
 *
 * Rien ne passe si l'utilisateur a demandé moins d'animations (réglage
 * « Réduire les animations » du téléphone).
 */

import { useEffect, useState } from 'react';

const FIRST_DELAY_MS = 1000; // avant le premier passage sur un écran
const PAUSE_MS = 2500;       // ciel vide entre deux passages

// Prochain appareil à faire passer (gardé d'un écran à l'autre).
let nextIndex = 0;
/*
 * Les appareils, dans l'ordre de passage.
 * width : largeur affichée (px) ; top : altitude (% de la hauteur de l'écran) ;
 * duration : durée de la traversée (s) ; opacity : plus loin = plus pâle ;
 * bob : léger tangage de haut en bas (petits avions lents).
 */
const FLYERS = [
  { name: 'helice',    Drawing: PropPlane,    width: 58,  top: 22, duration: 13, opacity: 0.32, bob: true },
  { name: 'ligne',     Drawing: Airliner,     width: 210, top: 9,  duration: 20, opacity: 0.26 },
  { name: 'militaire', Drawing: FighterJet,   width: 66,  top: 15, duration: 5,  opacity: 0.34 },
  { name: 'wright',    Drawing: WrightFlyer,  width: 84,  top: 27, duration: 18, opacity: 0.32, bob: true },
  { name: 'oiseaux',   Drawing: Birds,        width: 62,  top: 19, duration: 15, opacity: 0.38, bob: true },
];

export default function SkyFlyers() {
  // Index de l'appareil en train de passer, ou null quand le ciel est vide.
  const [current, setCurrent] = useState(null);

  useEffect(() => {
    // Moins d'animations demandé : on ne fait rien passer.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Ciel vide : on programme le prochain passage.
    if (current !== null) return;

    const delay = hasFlownOnce ? PAUSE_MS : FIRST_DELAY_MS;
    const timer = setTimeout(() => {
      hasFlownOnce = true;
      setCurrent(nextIndex);
      nextIndex = (nextIndex + 1) % FLYERS.length;
    }, delay);
    return () => clearTimeout(timer);
  }, [current]);

  if (current === null) return null;

  const { name, Drawing, width, top, duration, opacity, bob } = FLYERS[current];

  return (
    <div
      key={name}
      className="absolute left-0 text-brand-navy"
      style={{
        top: `${top}%`,
        width,
        opacity,
        animation: `sky-cross ${duration}s linear forwards`,
      }}
      onAnimationEnd={(event) => {
        // Seule la fin de la traversée compte (pas le tangage ni les ailes).
        if (event.target === event.currentTarget) setCurrent(null);
      }}
    >
      <div className={bob ? 'animate-sky-bob' : undefined}>
        <Drawing />
      </div>
    </div>
  );
}

// Vrai après le premier passage de la visite : les écrans suivants
// attendent la pause normale au lieu de la courte attente du début.
let hasFlownOnce = false;

/* ------------------------------------------------------------------ Dessins */
/* Tous vus de profil, nez vers la droite, couleur = currentColor. */

/** Petit avion de tourisme à aile haute et hélice. */
function PropPlane() {
  return (
    <svg viewBox="0 0 64 24" className="h-auto w-full" fill="currentColor">
      <path d="M6 10 C20 8 40 7 50 9 C55 10 57 12 57 13 C55 15 50 16 44 16 L16 15 Z" />
      <path d="M6 10 L3 2 L9 2 L16 10 Z" />
      <rect x="25" y="6.5" width="23" height="3" rx="1.5" />
      <path d="M37 8 L32 14" stroke="currentColor" strokeWidth="1.2" />
      <rect x="57.5" y="4" width="1.6" height="17" rx="0.8" />
      <path d="M41 16 L40 19" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="40" cy="20" r="2" />
    </svg>
  );
}

/** Avion de ligne, avec sa traînée de condensation blanche. */
function Airliner() {
  return (
    <svg viewBox="-150 0 270 30" className="h-auto w-full" fill="currentColor">
      <defs>
        <linearGradient id="sky-contrail" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {/* Traînée : dessinée en blanc, l'opacité générale la rend discrète. */}
      <rect x="-150" y="14" width="156" height="2.5" rx="1.25" fill="url(#sky-contrail)" />
      <path d="M10 12 L96 12 C106 12 112 15 114 16.5 C112 18.5 106 20 96 20 L24 20 C17 20 12 17 10 12 Z" />
      <path d="M10 12 L4 0 L13 0 L28 12 Z" />
      <path d="M48 17 L72 17 L60 27 L53 27 Z" opacity="0.8" />
      <rect x="57" y="21" width="15" height="5" rx="2.5" />
    </svg>
  );
}

/** Avion de chasse à aile delta et plans canard. */
function FighterJet() {
  return (
    <svg viewBox="0 0 80 24" className="h-auto w-full" fill="currentColor">
      <path d="M8 11 L60 10 L79 12 L60 14 L12 15 Z" />
      <path d="M20 13 L46 12 L28 20 L18 20 Z" />
      <path d="M8 11 L6 1 L12 1 L24 11 Z" />
      <path d="M51 11 L58 11 L54 14 Z" />
      <path d="M53 10 Q58 6.5 65 10 Z" />
    </svg>
  );
}

/** Flyer des frères Wright (1903) : biplan, gouvernail à l'arrière, profondeur à l'avant. */
function WrightFlyer() {
  return (
    <svg
      viewBox="0 0 90 30"
      className="h-auto w-full"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
    >
      {/* Les deux ailes et leurs montants */}
      <rect x="20" y="8" width="44" height="2" rx="1" stroke="none" />
      <rect x="20" y="20" width="44" height="2" rx="1" stroke="none" />
      <path d="M24 10 V20 M33 10 V20 M42 10 V20 M51 10 V20 M60 10 V20" fill="none" />
      {/* Gouvernail de profondeur, à l'avant */}
      <path d="M64 9 L78 12 M64 21 L78 17" fill="none" />
      <rect x="74" y="11" width="12" height="1.6" rx="0.8" stroke="none" />
      <rect x="74" y="16.5" width="12" height="1.6" rx="0.8" stroke="none" />
      {/* Gouvernail de direction, à l'arrière */}
      <path d="M20 10 L10 11 M20 21 L10 20" fill="none" />
      <rect x="5" y="9" width="1.6" height="12" rx="0.8" stroke="none" />
      <rect x="9" y="9" width="1.6" height="12" rx="0.8" stroke="none" />
      {/* Le pilote, allongé sur l'aile du bas */}
      <circle cx="42" cy="18" r="1.8" stroke="none" />
    </svg>
  );
}

/** Volée de quatre oiseaux qui battent des ailes, chacun à son rythme. */
function Birds() {
  const birds = [
    { x: 0,  y: 10, speed: 0.55 },
    { x: 20, y: 2,  speed: 0.7 },
    { x: 26, y: 18, speed: 0.6 },
    { x: 46, y: 8,  speed: 0.65 },
  ];
  return (
    <svg
      viewBox="0 0 64 26"
      className="h-auto w-full overflow-visible"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {birds.map((bird, index) => (
        <g key={index} transform={`translate(${bird.x} ${bird.y})`}>
          <path
            d="M0 4 Q4 0 8 4 Q12 0 16 4"
            className="animate-wing-flap"
            style={{ animationDuration: `${bird.speed}s` }}
          />
        </g>
      ))}
    </svg>
  );
}
