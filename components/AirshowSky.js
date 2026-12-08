'use client';

/**
 * components/AirshowSky.js
 *
 * Petit meeting aérien dans le ciel de l'écran « Shows & meetings »
 * (app/calendrier). Trois figures, chacune à son tour, en boucle (30 s) :
 *   1. un looping, avec sa traînée de fumée blanche ;
 *   2. une patrouille de 5 avions en flèche, fumées bleue, blanche et cyan ;
 *   3. un croisement : deux avions arrivent face à face et se frôlent.
 *
 * Fonctionnement : un seul dessin SVG. Chaque avion suit un tracé grâce à
 * <animateMotion> (rotate="auto" : il s'oriente dans le sens du vol). La fumée
 * est le même tracé, dessiné petit à petit (stroke-dashoffset de 1 à 0, avec
 * pathLength="1"), puis elle s'efface. keyTimes règle à quel moment du cycle
 * chaque figure a lieu.
 *
 * Décor seulement, mais AU-DESSUS du contenu (fixed, z-[5], sous les barres de
 * navigation) pour qu'on le voie : les figures ont lieu en haut de l'écran,
 * au-dessus du titre et des filtres, fumées assez légères pour laisser lire.
 * Sans clic possible (pointer-events-none), ignoré par le lecteur d'écran. Rien n'est affiché si l'utilisateur a
 * demandé moins d'animations (lu dans le navigateur au premier affichage).
 * Placé juste après <SkyBackground flyers={false} /> dans app/calendrier/page.js
 * (les avions qui passent d'habitude dans le ciel sont retirés sur cet écran).
 */

import { useEffect, useState } from 'react';

const CYCLE = '30s';

/*
 * Les tracés (repère 390 × 300 : le haut d'un écran de téléphone).
 * Ils commencent et finissent loin hors du repère (x de -420 à 820 environ) :
 * le SVG déborde de son cadre (overflow-visible), donc même sur un grand écran
 * les avions entrent par un bord et sortent par l'autre au lieu d'apparaître
 * ou de s'arrêter au milieu.
 * from / to : moment de la figure dans le cycle (0 = début, 1 = fin).
 * smoke : classe de couleur de la fumée.
 */
const LOOP = {
  path: 'M -420 200 L 270 200 A 50 50 0 1 0 270 100 A 50 50 0 1 0 270 200 L 820 200',
  from: 0, to: 0.32, smoke: 'stroke-cloud',
};

// Patrouille en flèche : 5 tracés parallèles qui montent en diagonale
const FORMATION = [
  { dx: 0,   dy: 0,  smoke: 'stroke-brand-blue' },
  { dx: -26, dy: 16, smoke: 'stroke-cloud' },
  { dx: -26, dy: -16, smoke: 'stroke-cloud' },
  { dx: -52, dy: 32, smoke: 'stroke-brand-cyan' },
  { dx: -52, dy: -32, smoke: 'stroke-brand-cyan' },
].map(({ dx, dy, smoke }) => ({
  path: `M ${-460 + dx} ${440 + dy} L ${850 + dx} ${-150 + dy}`,
  from: 0.35, to: 0.64, smoke,
}));

// Croisement : deux avions face à face, légèrement courbés
const CROSS = [
  { path: 'M -420 150 Q 195 30 810 150', from: 0.67, to: 0.9, smoke: 'stroke-cloud' },
  { path: 'M 810 50 Q 195 170 -420 50', from: 0.67, to: 0.9, smoke: 'stroke-cloud' },
];

const FIGURES = [LOOP, ...FORMATION, ...CROSS];

export default function AirshowSky() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    // Moins d'animations demandé : on n'affiche rien
    setEnabled(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  if (!enabled) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      <svg viewBox="0 0 390 300" preserveAspectRatio="xMidYMin meet" className="absolute inset-x-0 top-0 h-[300px] w-full overflow-visible lg:top-16 lg:h-[420px]" fill="none">
        <defs>
          {/* Avion de chasse vu de profil, centré, nez vers la droite (+x) */}
          <g id="voltige-jet" className="fill-brand-navy">
            <path d="M-16 -1 L6 -2 L17 0 L6 2 L-12 3 Z" />
            <path d="M-8 1 L4 0.5 L-4 6 L-10 6 Z" />
            <path d="M-16 -1 L-18 -8 L-13 -8 L-7 -1 Z" />
            <path d="M3 -2 Q7 -5 11 -1.5 Z" />
          </g>
        </defs>

        {FIGURES.map((figure, index) => (
          <Figure key={index} {...figure} />
        ))}
      </svg>
    </div>
  );
}

/** Un avion qui suit son tracé, et la fumée qui se dessine derrière lui. */
function Figure({ path, from, to, smoke }) {
  // Moments clés dans le cycle : rien → vol (from → to) → fumée qui s'efface → rien
  const fade = Math.min(to + 0.08, 0.99);
  const times = `0;${from};${to};${fade};1`;

  return (
    <g>
      {/* Fumée : le tracé se dessine pendant le vol, puis disparaît */}
      <path
        d={path}
        pathLength="1"
        className={smoke}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="1 1"
        opacity="0"
      >
        <animate attributeName="stroke-dashoffset" dur={CYCLE} repeatCount="indefinite"
                 values="1;1;0;0;1" keyTimes={times} />
        <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite"
                 values="0;0.55;0.4;0;0" keyTimes={times} />
      </path>

      {/* Avion : visible seulement pendant sa figure */}
      <g opacity="0">
        <use href="#voltige-jet" opacity="0.85" />
        <animateMotion dur={CYCLE} repeatCount="indefinite" rotate="auto" path={path}
                       keyPoints="0;0;1;1;1" keyTimes={times} calcMode="linear" />
        <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite"
                 values="0;1;1;0;0" keyTimes={times} calcMode="discrete" />
      </g>
    </g>
  );
}
