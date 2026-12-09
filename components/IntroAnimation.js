'use client';

/**
 * components/IntroAnimation.js
 *
 * Petite « vidéo » dessinée de la présentation (WelcomeIntro) : un avion à
 * hélice traverse le ciel avec la banderole du slogan ; au meeting, un avion passe, un spectateur lève son téléphone et le photographie, la
 * photo s'envole dans son Hangar et rapporte des points. En boucle, 12 s.
 *
 * Fabrication : un dessin SVG animé avec <animate>, <animateMotion> et
 * <set> (SMIL), sans fichier vidéo ni bibliothèque, dans le style des autres
 * décors (silhouettes bleu nuit). Chaque animation dure CYCLE et se répète ;
 * keyTimes (0 à 1) place chaque moment dans le cycle (0,25 = 3 s).
 *
 * Props : slogan {string}  texte de la banderole (SLOGAN, lib/intro.js)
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

/*
 * Foule du meeting, de dos et en pâle : silhouettes variées (casquette,
 * queue de cheval, enfant sur les épaules…). kind choisit la silhouette.
 */
function Spectator({ x, kind, scale = 1 }) {
  return (
    <g transform={`translate(${x} 200) scale(${scale})`} style={{ fill: PALE }}>
      {/* Épaules arrondies */}
      <path d="M-12 8 Q-12 -6 0 -7 Q12 -6 12 8 Z" />
      {kind === 'enfant' ? (
        <>
          {/* Enfant assis sur les épaules */}
          <circle cx="0" cy="-12" r="5.5" />
          <path d="M-7 -5 Q0 -22 7 -5 Z" />
          <circle cx="0" cy="-27" r="4.5" />
          <path d="M-8 -14 L-3 -18 M8 -14 L3 -18" style={{ stroke: PALE }} strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="0" cy="-13" r="6.5" />
          {kind === 'casquette' && <path d="M-7 -15 Q0 -23 7 -15 L12 -14 L-7 -13 Z" />}
          {kind === 'cheveux' && <path d="M5 -16 Q12 -10 9 -2 Q7 -8 4 -10 Z" />}
          {kind === 'bras' && <path d="M9 -2 L15 -18" style={{ stroke: PALE }} strokeWidth="3.5" strokeLinecap="round" />}
        </>
      )}
    </g>
  );
}

const CROWD = [
  { x: 122, kind: 'casquette' }, { x: 148, kind: 'cheveux', scale: 0.92 }, { x: 172, kind: 'enfant' },
  { x: 198, kind: 'simple', scale: 0.95 }, { x: 224, kind: 'bras' }, { x: 250, kind: 'casquette', scale: 0.9 },
  { x: 276, kind: 'cheveux' }, { x: 302, kind: 'simple', scale: 0.93 }, { x: 330, kind: 'enfant', scale: 0.95 },
];

/** Petit avion à hélice de profil, nez vers la droite, qui tire la banderole. */
function PropPlane() {
  return (
    <g style={{ fill: NAVY }}>
      <path d="M-14 -1 Q-4 -4 8 -3 Q14 -2 15 0 Q14 2 8 2.5 L-14 2 Z" />
      <path d="M-2 0 L6 0 L1 9 L-4 9 Z" />
      <path d="M-14 -1 L-17 -8 L-12 -8 L-8 -1 Z" />
      <path d="M2 -3 Q5 -7 9 -3 Z" style={{ fill: 'var(--color-brand-blue-soft)' }} />
      {/* Hélice qui tourne (trait qui s'allonge et se raccourcit) */}
      <rect x="15.5" y="-6" width="1.6" height="12" rx="0.8">
        <animate attributeName="height" dur="0.18s" repeatCount="indefinite" values="12;3;12" />
        <animate attributeName="y" dur="0.18s" repeatCount="indefinite" values="-6;-1.5;-6" />
      </rect>
    </g>
  );
}

/*
 * La banderole du slogan, tirée par l'avion à hélice. Le tissu ondule : son
 * contour change de forme en boucle (attribut d animé), le texte reste lisible.
 */
const BANNER_W = 176;
function bannerPath(phase) {
  // Bord haut et bord bas en vagues, décalés selon la phase (0, 1 ou 2)
  const waves = [[0, -2.5, 0, 2.5], [2.5, 0, -2.5, 0], [-2.5, 0, 2.5, 0]][phase];
  const [a, b, c, d] = waves;
  return `M 0 ${a} Q ${BANNER_W * 0.25} ${-5 + b} ${BANNER_W * 0.5} ${c} Q ${BANNER_W * 0.75} ${5 + d} ${BANNER_W} ${a + 1}
          L ${BANNER_W + 3} ${22 + a + 1} Q ${BANNER_W * 0.75} ${27 + d} ${BANNER_W * 0.5} ${22 + c} Q ${BANNER_W * 0.25} ${17 + b} 0 ${22 + a} Z`;
}

/** Ligne du milieu de la banderole, qui ondule avec elle : le texte la suit. */
function bannerMidline(phase) {
  const [a, b, c, d] = [[0, -2.5, 0, 2.5], [2.5, 0, -2.5, 0], [-2.5, 0, 2.5, 0]][phase];
  return `M 6 ${11 + a} Q ${BANNER_W * 0.25} ${6 + b} ${BANNER_W * 0.5} ${11 + c} Q ${BANNER_W * 0.75} ${16 + d} ${BANNER_W - 4} ${11.5 + a}`;
}

const WAVE = '1.4s';

function SloganBanner({ slogan }) {
  return (
    <g>
      {/* Avion et banderole avancent de gauche à droite pendant tout le cycle :
          la banderole est en entier dans le cadre pendant les 5 premières
          secondes (le slogan se lit dès l'ouverture), puis sort à droite */}
      <animateMotion dur={CYCLE} repeatCount="indefinite" path="M 200 20 L 610 14" />
      <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" values="0;1;1" keyTimes="0;0.04;1" />
      {/* Câble entre l'avion et la banderole */}
      <path d="M -16 2 L -34 10" style={{ stroke: NAVY }} strokeWidth="1" />
      <g transform={`translate(${-34 - BANNER_W} 0)`}>
        <path d={bannerPath(0)} style={{ fill: 'var(--color-surface-raised)', stroke: 'var(--color-line)' }} strokeWidth="1">
          <animate
            attributeName="d"
            dur={WAVE}
            repeatCount="indefinite"
            values={`${bannerPath(0)};${bannerPath(1)};${bannerPath(2)};${bannerPath(0)}`}
          />
        </path>
        {/* Le texte suit la ligne du milieu, qui ondule au même rythme que le tissu */}
        <path id="banderole-milieu" d={bannerMidline(0)} fill="none">
          <animate
            attributeName="d"
            dur={WAVE}
            repeatCount="indefinite"
            values={`${bannerMidline(0)};${bannerMidline(1)};${bannerMidline(2)};${bannerMidline(0)}`}
          />
        </path>
        <text
          className="font-display"
          fontSize="13"
          fontWeight="700"
          letterSpacing="0.5"
          dy="4.5"
          style={{ fill: 'var(--color-brand-navy)' }}
        >
          <textPath href="#banderole-milieu" startOffset="50%" textAnchor="middle">
            {slogan.toUpperCase()}
          </textPath>
        </text>
      </g>
      <PropPlane />
    </g>
  );
}

/** Le spectateur au premier plan : casquette, veste, pantalon, baskets. */
function Hero() {
  const JACKET = 'var(--color-brand-blue)';
  return (
    <g>
      {/* Jambes et baskets */}
      <path d="M57 210 L84 210 L82 244 L73 244 L70.5 224 L68 244 L59 244 Z" style={{ fill: NAVY }} />
      <ellipse cx="63" cy="246" rx="7" ry="3.2" style={{ fill: NAVY }} />
      <ellipse cx="78" cy="246" rx="7" ry="3.2" style={{ fill: NAVY }} />
      {/* Bras gauche, le long du corps */}
      <path d="M57 170 Q51 184 53 200" fill="none" style={{ stroke: NAVY }} strokeWidth="7" strokeLinecap="round" />
      {/* Veste, avec sa fermeture */}
      <path d="M54 176 Q54 162 70 160 Q86 162 86 176 L85 213 L55 213 Z" style={{ fill: JACKET }} />
      <path d="M70 165 L70 212" style={{ stroke: 'var(--color-brand-blue-strong)' }} strokeWidth="1.5" />
      <path d="M63 160 L70 168 L77 160" fill="none" style={{ stroke: 'var(--color-brand-blue-strong)' }} strokeWidth="2" strokeLinejoin="round" />
      {/* Tête et casquette */}
      <rect x="66" y="152" width="8" height="8" rx="2" style={{ fill: NAVY }} />
      <circle cx="70" cy="144" r="11" style={{ fill: NAVY }} />
      <path d="M59 142 Q60 129 71 129 Q81 129 82 140 Z" style={{ fill: JACKET }} />
      <path d="M78 139 L90 140 Q88 143 80 143 Z" style={{ fill: JACKET }} />
    </g>
  );
}

export default function IntroAnimation({ slogan }) {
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
    <figure className="flex min-h-0 flex-1 flex-col gap-2">
      <svg
        ref={svgRef}
        viewBox="0 0 360 250"
        preserveAspectRatio="xMidYMid meet"
        className="max-h-[46dvh] w-full"
        role="img"
        aria-label={`${slogan}. Au meeting, un spectateur photographie un avion qui passe ; la photo rejoint son Hangar et lui rapporte 50 points.`}
      >
        {/* Avion à banderole avec le slogan */}
        <SloganBanner slogan={slogan} />

        {/* Sol et foule */}
        <rect x="0" y="196" width="360" height="54" rx="10" style={{ fill: GROUND }} />
        {CROWD.map(person => <Spectator key={person.x} {...person} />)}

        {/* L'avion de chasse traverse le ciel et sort à droite (0 à 6,75 s ; même
            vitesse qu'avant, il passe devant le viseur à 3,2 s). Le tracé va
            loin hors du cadre : sur un écran large, le dessin déborde du cadre
            du SVG, et l'avion ne doit pas s'y arrêter. */}
        <g>
          <animateMotion
            dur={CYCLE}
            repeatCount="indefinite"
            path="M -40 78 L 620 39"
            keyPoints="0;1;1"
            keyTimes="0;0.5625;1"
            calcMode="linear"
          />
          <g transform="scale(1.7)"><Jet /></g>
        </g>

        {/* Viseur autour de l'avion au moment de la photo (≈ 3,2 s) */}
        <g style={{ stroke: 'var(--color-brand-blue)' }} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0">
          <Show from={2.6} to={3.8} />
          <path d="M246 54 v-8 h10 M290 46 h10 v8 M300 66 v8 h-10 M256 74 h-10 v-8" />
        </g>

        {/* Éclair du flash */}
        <rect width="360" height="250" fill="white" opacity="0">
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" values="0;0;0.55;0;0" keyTimes="0;0.265;0.272;0.31;1" />
        </rect>

        {/* Le spectateur au premier plan */}
        <Hero />
        {/* Bras droit baissé, téléphone en main (début et fin) */}
        <g opacity="1">
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" calcMode="discrete" values="1;0;1" keyTimes="0;0.18;0.86" />
          <path d="M83 170 Q90 182 89 194" fill="none" style={{ stroke: NAVY }} strokeWidth="7" strokeLinecap="round" />
          <rect x="85" y="188" width="9" height="14" rx="2" style={{ fill: NAVY }} />
        </g>
        {/* Bras droit levé, téléphone vers l'avion */}
        <g opacity="0">
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" calcMode="discrete" values="0;1;0" keyTimes="0;0.18;0.86" />
          <path d="M83 170 Q97 160 99 140" fill="none" style={{ stroke: NAVY }} strokeWidth="7" strokeLinecap="round" />
          <g transform="rotate(-18 101 126)">
            <rect x="95" y="116" width="12" height="19" rx="2.5" style={{ fill: NAVY }} />
            <rect x="97" y="118.5" width="8" height="12" rx="1" style={{ fill: 'var(--color-brand-cyan)' }} />
          </g>
          {/* Petit flash au bout du téléphone */}
          <circle cx="104" cy="117" r="0" fill="white">
            <animate attributeName="r" dur={CYCLE} repeatCount="indefinite" values="0;0;14;0;0" keyTimes="0;0.265;0.28;0.32;1" />
          </circle>
        </g>

        {/* Mon Hangar : la collection où la photo va se ranger */}
        <g>
          <rect x="214" y="112" width="134" height="74" rx="12" style={{ fill: 'var(--color-surface-raised)', stroke: 'var(--color-line)' }} strokeWidth="1.5" />
          <text x="226" y="131" className="font-display" fontSize="14" fontWeight="700" style={{ fill: 'var(--color-ink)' }}>MON HANGAR</text>
          {/* Deux avions déjà collectionnés, une place libre */}
          {[226, 266].map(x => (
            <g key={x}>
              <rect x={x} y="140" width="32" height="24" rx="4" style={{ fill: 'var(--color-brand-blue-soft)' }} />
              <g transform={`translate(${x + 16} 152) scale(0.7)`}><Jet fill={PALE} /></g>
            </g>
          ))}
          <rect x="306" y="140" width="32" height="24" rx="4" fill="none" style={{ stroke: 'var(--color-line)' }} strokeWidth="1.5" strokeDasharray="3 3" />
          {/* Nom de l'avion reconnu, quand la photo arrive */}
          <text x="226" y="178" fontSize="10.5" fontWeight="600" style={{ fill: 'var(--color-brand-blue)' }} opacity="0">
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
            path="M 88 104 Q 200 40 306 140"
            keyPoints="0;0;1;1"
            keyTimes="0;0.31;0.46;1"
            calcMode="linear"
          />
          <rect width="32" height="24" rx="4" style={{ fill: 'var(--color-brand-blue-soft)', stroke: 'white' }} strokeWidth="2" />
          <g transform="translate(16 12) scale(0.7)"><Jet /></g>
        </g>

        {/* +50 pts : la récompense */}
        <text x="281" y="104" textAnchor="middle" className="font-display" fontSize="24" fontWeight="700" style={{ fill: 'var(--color-reward)' }} opacity="0">
          <Show from={7.8} to={11.6} />
          <animateTransform attributeName="transform" type="translate" dur={CYCLE} repeatCount="indefinite" values="0 8;0 8;0 0;0 0" keyTimes="0;0.65;0.69;1" />
          +50 PTS
        </text>
      </svg>

      {/* Légendes : celle du moment, ou toutes si l'animation est figée */}
      <figcaption className="min-h-12 text-center">
        {still ? (
          <ol className="typo-body-sm flex flex-col gap-0.5 text-ink">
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
