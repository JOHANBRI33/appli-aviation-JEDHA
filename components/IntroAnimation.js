'use client';

/**
 * components/IntroAnimation.js
 *
 * Petite « vidéo » dessinée de la présentation (WelcomeIntro) : au meeting,
 * un avion passe, un spectateur lève son téléphone et le photographie, la
 * photo s'envole dans son Hangar et rapporte des points. En boucle, 12 s.
 *
 * Fabrication : un dessin SVG animé avec <animate>, <animateMotion> et
 * <set> (SMIL), sans fichier vidéo ni bibliothèque, dans le style des autres
 * décors (silhouettes bleu nuit). Chaque animation dure CYCLE et se répète ;
 * keyTimes (0 à 1) place chaque moment dans le cycle (0,25 = 3 s).
 *
 * Légendes : sous le dessin, elles suivent l'horloge du SVG
 * (getCurrentTime), pour rester calées sur l'image.
 *
 * Moins d'animations demandé : le dessin est figé sur la dernière image
 * (photo rangée, +50 pts) et les 4 légendes sont écrites l'une sous l'autre.
 */

import { useEffect, useRef, useState } from 'react';

const CYCLE_S = 12;
const CYCLE = `${CYCLE_S}s`;
// Image montrée quand les animations sont coupées (photo rangée, points gagnés)
const STILL_TIME_S = 9.5;

// Légendes, avec le moment (en secondes) où chacune commence
export const CAPTIONS = [
  { from: 0, text: 'Au meeting, un avion passe…' },
  { from: 2.8, text: 'Un clic : tu le prends en photo.' },
  { from: 5.2, text: 'L’IA le reconnaît : c’est un Rafale !' },
  { from: 7.8, text: 'Il rejoint ton Hangar et te rapporte des points.' },
];

// Couleurs de la charte (variables CSS), mélangées pour les silhouettes pâles
const NAVY = 'var(--color-brand-navy)';
const PALE = 'color-mix(in srgb, var(--color-brand-navy) 22%, var(--color-surface))';
const GROUND = 'color-mix(in srgb, var(--color-brand-navy) 10%, var(--color-surface))';

// Visible seulement entre deux moments du cycle (en secondes) : valeurs de <animate>
function visibleBetween(fromS, toS) {
  const a = (fromS / CYCLE_S).toFixed(3);
  const b = (toS / CYCLE_S).toFixed(3);
  return { values: '0;0;1;1;0;0', keyTimes: `0;${a};${a};${b};${b};1` };
}

function Show({ from, to }) {
  const { values, keyTimes } = visibleBetween(from, to);
  return <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" calcMode="discrete" values={values} keyTimes={keyTimes} />;
}

/** Avion de chasse de profil, nez vers la droite (même dessin que la voltige du Calendrier). */
function Jet({ fill = NAVY }) {
  return (
    <g style={{ fill }}>
      <path d="M-16 -1 L6 -2 L17 0 L6 2 L-12 3 Z" />
      <path d="M-8 1 L4 0.5 L-4 6 L-10 6 Z" />
      <path d="M-16 -1 L-18 -8 L-13 -8 L-7 -1 Z" />
      <path d="M3 -2 Q7 -5 11 -1.5 Z" />
    </g>
  );
}

/** Spectateur de dos dans la foule (tête et épaules). */
function Spectator({ x, scale = 1 }) {
  return (
    <g transform={`translate(${x} 228) scale(${scale})`} style={{ fill: PALE }}>
      <circle cx="0" cy="-14" r="6" />
      <path d="M-11 6 Q-10 -6 0 -6 Q10 -6 11 6 Z" />
    </g>
  );
}

export default function IntroAnimation() {
  const svgRef = useRef(null);
  const [caption, setCaption] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;

    if (prefersReducedMotion()) {
      // Image fixe : on arrête l'horloge du SVG sur la dernière scène
      svg.pauseAnimations();
      svg.setCurrentTime(STILL_TIME_S);
      setStill(true);
      return undefined;
    }

    // Légende du moment, lue sur l'horloge du SVG
    const timer = setInterval(() => {
      const t = svg.getCurrentTime() % CYCLE_S;
      let index = 0;
      CAPTIONS.forEach((c, i) => { if (t >= c.from) index = i; });
      setCaption(index);
    }, 200);
    return () => clearInterval(timer);
  }, []);

  return (
    <figure className="flex flex-col gap-3">
      <svg
        ref={svgRef}
        viewBox="0 0 360 300"
        className="w-full overflow-hidden rounded-lg"
        role="img"
        aria-label="Au meeting, un spectateur photographie un avion qui passe ; la photo rejoint son Hangar et lui rapporte 50 points."
      >
        {/* Sol et foule */}
        <rect x="0" y="236" width="360" height="64" style={{ fill: GROUND }} />
        {[120, 150, 178, 205, 232, 262, 292, 322].map((x, i) => (
          <Spectator key={x} x={x} scale={i % 2 ? 0.9 : 1} />
        ))}

        {/* L'avion traverse le ciel (0 à 4,5 s) */}
        <g>
          <animateMotion
            dur={CYCLE}
            repeatCount="indefinite"
            path="M -40 90 L 400 60"
            keyPoints="0;1;1"
            keyTimes="0;0.375;1"
            calcMode="linear"
          />
          <g transform="scale(1.7)"><Jet /></g>
        </g>

        {/* Viseur autour de l'avion au moment de la photo (≈ 3,2 s) */}
        <g style={{ stroke: 'var(--color-brand-blue)' }} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0">
          <Show from={2.6} to={3.8} />
          <path d="M246 56 v-8 h10 M290 48 h10 v8 M300 82 v8 h-10 M256 90 h-10 v-8" />
        </g>

        {/* Éclair du flash */}
        <rect width="360" height="300" fill="white" opacity="0">
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" values="0;0;0.55;0;0" keyTimes="0;0.265;0.272;0.31;1" />
        </rect>

        {/* Le spectateur au premier plan */}
        <g style={{ fill: NAVY }}>
          <circle cx="70" cy="203" r="12" />
          <path d="M56 218 Q70 211 84 218 L87 262 L53 262 Z" />
          <rect x="57" y="260" width="11" height="34" rx="4" />
          <rect x="72" y="260" width="11" height="34" rx="4" />
        </g>
        {/* Bras baissé, téléphone en main (début et fin) */}
        <g style={{ stroke: NAVY }} strokeWidth="7" strokeLinecap="round" opacity="1">
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" calcMode="discrete" values="1;0;1" keyTimes="0;0.18;0.86" />
          <path d="M80 224 L92 242" fill="none" />
          <rect x="89" y="236" width="9" height="14" rx="2" style={{ fill: NAVY }} strokeWidth="0" />
        </g>
        {/* Bras levé, téléphone vers l'avion */}
        <g opacity="0">
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" calcMode="discrete" values="0;1;0" keyTimes="0;0.18;0.86" />
          <path d="M80 224 L100 192" fill="none" style={{ stroke: NAVY }} strokeWidth="7" strokeLinecap="round" />
          <rect x="96" y="172" width="11" height="17" rx="2" transform="rotate(-20 101 180)" style={{ fill: NAVY }} />
          {/* Petit flash au bout du téléphone */}
          <circle cx="106" cy="174" r="0" fill="white">
            <animate attributeName="r" dur={CYCLE} repeatCount="indefinite" values="0;0;14;0;0" keyTimes="0;0.265;0.28;0.32;1" />
          </circle>
        </g>

        {/* Mon Hangar : la collection où la photo va se ranger */}
        <g>
          <rect x="214" y="150" width="134" height="76" rx="12" style={{ fill: 'var(--color-surface-raised)', stroke: 'var(--color-line)' }} strokeWidth="1.5" />
          <text x="226" y="170" className="font-display" fontSize="14" fontWeight="700" style={{ fill: 'var(--color-ink)' }}>MON HANGAR</text>
          {/* Deux avions déjà collectionnés, une place libre */}
          {[226, 266].map(x => (
            <g key={x}>
              <rect x={x} y="180" width="32" height="24" rx="4" style={{ fill: 'var(--color-brand-blue-soft)' }} />
              <g transform={`translate(${x + 16} 192) scale(0.7)`}><Jet fill={PALE} /></g>
            </g>
          ))}
          <rect x="306" y="180" width="32" height="24" rx="4" fill="none" style={{ stroke: 'var(--color-line)' }} strokeWidth="1.5" strokeDasharray="3 3" />
          {/* Nom de l'avion reconnu, quand la photo arrive */}
          <text x="226" y="219" fontSize="10.5" fontWeight="600" style={{ fill: 'var(--color-brand-blue)' }} opacity="0">
            <Show from={5.6} to={11.6} />
            Dassault Rafale · Or
          </text>
        </g>

        {/* La photo prise : part du téléphone et se range dans la place libre */}
        <g opacity="0">
          <Show from={3.5} to={11.6} />
          <animateMotion
            dur={CYCLE}
            repeatCount="indefinite"
            path="M 92 160 Q 200 70 306 180"
            keyPoints="0;0;1;1"
            keyTimes="0;0.31;0.46;1"
            calcMode="linear"
          />
          <rect width="32" height="24" rx="4" style={{ fill: 'var(--color-brand-blue-soft)', stroke: 'white' }} strokeWidth="2" />
          <g transform="translate(16 12) scale(0.7)"><Jet /></g>
        </g>

        {/* +50 pts : la récompense */}
        <text x="281" y="140" textAnchor="middle" className="font-display" fontSize="24" fontWeight="700" style={{ fill: 'var(--color-reward)' }} opacity="0">
          <Show from={7.8} to={11.6} />
          <animateTransform attributeName="transform" type="translate" dur={CYCLE} repeatCount="indefinite" values="0 8;0 8;0 0;0 0" keyTimes="0;0.65;0.69;1" />
          +50 PTS
        </text>
      </svg>

      {/* Légendes : celle du moment, ou toutes si l'animation est figée */}
      <figcaption className="min-h-14 text-center">
        {still ? (
          <ol className="typo-body flex flex-col gap-1 text-ink">
            {CAPTIONS.map(c => <li key={c.from}>{c.text}</li>)}
          </ol>
        ) : (
          <>
            <p key={caption} aria-hidden="true" className="typo-body-lg font-semibold text-ink">{CAPTIONS[caption].text}</p>
            {/* Lecteurs d'écran : les 4 étapes d'un coup, sans changer toutes les 3 s */}
            <ol className="sr-only">
              {CAPTIONS.map(c => <li key={c.from}>{c.text}</li>)}
            </ol>
          </>
        )}
      </figcaption>
    </figure>
  );
}

/** true si l'utilisateur a demandé moins d'animations dans les réglages. */
function prefersReducedMotion() {
  return typeof globalThis.matchMedia === 'function'
    && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
