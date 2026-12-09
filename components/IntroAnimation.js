'use client';

/**
 * components/IntroAnimation.js
 *
 * Petite « vidéo » dessinée de la présentation (WelcomeIntro) : sous un
 * soleil (halo), un avion à hélice traverse le ciel avec la banderole du
 * slogan, puis sort entièrement de l'écran ; au meeting, devant une tribune à
 * trois gradins pleine de spectateurs, un avion passe, un spectateur lève son
 * téléphone et le photographie ; la carte « Mon Hangar » apparaît, la photo
 * s'y range et rapporte des points. En boucle, 12 s.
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
// Le sol, la tribune et le spectateur sont descendus de SCENE_DY sous le ciel
const SCENE_DY = 35;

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
 * Tribune du meeting : trois gradins en escalier (le plus haut au fond) et des
 * spectateurs assis, plus petits au fond. Chaque spectateur a un tee-shirt de
 * couleur, une tête, une coiffure (casquette, queue de cheval, chignon, bonnet)
 * et parfois un geste (bras levé vers l'avion, téléphone, applaudissements).
 */
const SKIN = 'color-mix(in srgb, var(--color-brand-navy) 40%, var(--color-surface))';
const SHIRTS = [
  'color-mix(in srgb, var(--color-brand-blue) 45%, var(--color-surface))',
  'color-mix(in srgb, var(--color-reward) 45%, var(--color-surface))',
  'color-mix(in srgb, var(--color-brand-cyan) 55%, var(--color-surface))',
  'color-mix(in srgb, var(--color-brand-navy) 55%, var(--color-surface))',
  'color-mix(in srgb, var(--color-success) 40%, var(--color-surface))',
];
const HAIR = 'color-mix(in srgb, var(--color-brand-navy) 65%, var(--color-surface))';

// Gradins : bord du siège (y), du fond vers l'avant, et taille des spectateurs
const TIERS = [
  { y: 160, scale: 0.78, face: 'color-mix(in srgb, var(--color-brand-navy) 26%, var(--color-surface))' },
  { y: 176, scale: 0.88, face: 'color-mix(in srgb, var(--color-brand-navy) 20%, var(--color-surface))' },
  { y: 192, scale: 1, face: 'color-mix(in srgb, var(--color-brand-navy) 14%, var(--color-surface))' },
];

// Spectateurs de chaque gradin : position, couleur du tee-shirt, coiffure, geste
const SEATS = [
  [
    { x: 126, shirt: 3, hair: 'casquette' }, { x: 146, shirt: 0, hair: 'court' }, { x: 166, shirt: 1, hair: 'chignon' },
    { x: 186, shirt: 4, hair: 'court', gesture: 'bras' }, { x: 206, shirt: 2, hair: 'bonnet' }, { x: 226, shirt: 0, hair: 'queue' },
    { x: 246, shirt: 3, hair: 'court' }, { x: 266, shirt: 1, hair: 'casquette' }, { x: 286, shirt: 4, hair: 'queue' },
    { x: 306, shirt: 2, hair: 'court', gesture: 'bras' }, { x: 326, shirt: 0, hair: 'chignon' }, { x: 346, shirt: 3, hair: 'court' },
  ],
  [
    { x: 132, shirt: 1, hair: 'queue', gesture: 'applaudit' }, { x: 155, shirt: 2, hair: 'court' }, { x: 178, shirt: 0, hair: 'casquette', gesture: 'telephone' },
    { x: 201, shirt: 3, hair: 'chignon' }, { x: 224, shirt: 4, hair: 'court', gesture: 'bras' }, { x: 247, shirt: 1, hair: 'bonnet' },
    { x: 270, shirt: 2, hair: 'queue' }, { x: 293, shirt: 0, hair: 'court', gesture: 'applaudit' }, { x: 316, shirt: 3, hair: 'casquette' },
    { x: 339, shirt: 4, hair: 'court' },
  ],
  [
    { x: 138, shirt: 0, hair: 'court', gesture: 'bras' }, { x: 164, shirt: 4, hair: 'queue' }, { x: 190, shirt: 1, hair: 'casquette', gesture: 'telephone' },
    { x: 216, shirt: 2, hair: 'chignon', gesture: 'applaudit' }, { x: 242, shirt: 3, hair: 'court' }, { x: 268, shirt: 0, hair: 'bonnet', gesture: 'bras' },
    { x: 294, shirt: 1, hair: 'court' }, { x: 320, shirt: 4, hair: 'queue', gesture: 'telephone' }, { x: 346, shirt: 2, hair: 'casquette' },
  ],
];

/** Un spectateur assis, de dos (origine : milieu de son siège). */
function Spectator({ x, y, scale, shirt, hair, gesture }) {
  const shirtColor = SHIRTS[shirt];
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* Bras levé vers l'avion, ou téléphone tendu (derrière le buste) */}
      {gesture === 'bras' && (
        <path d="M6 -10 L12 -26" style={{ stroke: shirtColor }} strokeWidth="4" strokeLinecap="round" />
      )}
      {gesture === 'telephone' && (
        <>
          <path d="M6 -10 L10 -22" style={{ stroke: shirtColor }} strokeWidth="4" strokeLinecap="round" />
          <rect x="7.5" y="-30" width="6" height="9" rx="1.2" style={{ fill: NAVY }} />
        </>
      )}
      {/* Buste (tee-shirt) */}
      <path d="M-9 0 L-8 -11 Q0 -16 8 -11 L9 0 Z" style={{ fill: shirtColor }} />
      {/* Applaudit : les deux mains se rejoignent devant, en rythme */}
      {gesture === 'applaudit' && (
        <g>
          <animateTransform attributeName="transform" type="translate" dur="0.5s" repeatCount="indefinite" values="0 0;0 -2;0 0" />
          <path d="M-6 -9 L-1 -17 M6 -9 L1 -17" style={{ stroke: shirtColor }} strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
      {/* Cou et tête */}
      <rect x="-2" y="-16" width="4" height="4" style={{ fill: SKIN }} />
      <circle cx="0" cy="-20.5" r="5.5" style={{ fill: SKIN }} />
      {/* Coiffure (vue de dos, elle couvre l'arrière de la tête) */}
      {hair === 'court' && <path d="M-5.6 -20 Q-5.5 -26.5 0 -26.5 Q5.5 -26.5 5.6 -20 Q0 -22 -5.6 -20 Z" style={{ fill: HAIR }} />}
      {hair === 'casquette' && (
        <path d="M-6 -20 Q-6 -27.5 0 -27.5 Q6 -27.5 6 -20 Z" style={{ fill: SHIRTS[(shirt + 1) % SHIRTS.length] }} />
      )}
      {hair === 'bonnet' && (
        <>
          <path d="M-6 -19.5 Q-6 -28 0 -28 Q6 -28 6 -19.5 Z" style={{ fill: SHIRTS[(shirt + 2) % SHIRTS.length] }} />
          <circle cx="0" cy="-28.5" r="1.8" style={{ fill: SHIRTS[(shirt + 2) % SHIRTS.length] }} />
        </>
      )}
      {hair === 'queue' && (
        <>
          <path d="M-5.6 -19 Q-5.5 -26.5 0 -26.5 Q5.5 -26.5 5.6 -19 Z" style={{ fill: HAIR }} />
          <path d="M0 -21 Q3 -15 1 -11" fill="none" style={{ stroke: HAIR }} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {hair === 'chignon' && (
        <>
          <path d="M-5.6 -19.5 Q-5.5 -26.5 0 -26.5 Q5.5 -26.5 5.6 -19.5 Z" style={{ fill: HAIR }} />
          <circle cx="0" cy="-27" r="2.8" style={{ fill: HAIR }} />
        </>
      )}
    </g>
  );
}

/** La tribune : gradins du fond vers l'avant, chacun avec ses spectateurs. */
function Grandstand() {
  return (
    <g>
      {TIERS.map((tier, i) => (
        <g key={tier.y}>
          {/* Le gradin : un bloc qui descend jusqu'au sol, avec le bord du banc plus clair */}
          <rect x="108" y={tier.y} width="252" height={210 - tier.y} style={{ fill: tier.face }} />
          <rect x="108" y={tier.y} width="252" height="3" style={{ fill: 'var(--color-surface-raised)' }} opacity="0.7" />
          {SEATS[i].map(seat => <Spectator key={seat.x} y={tier.y} scale={tier.scale} {...seat} />)}
        </g>
      ))}
      {/* Rambarde devant la tribune */}
      <path d="M108 203 H360" style={{ stroke: NAVY }} strokeWidth="1.5" opacity="0.5" />
      {[120, 160, 200, 240, 280, 320, 358].map(x => (
        <path key={x} d={`M${x} 203 V210`} style={{ stroke: NAVY }} strokeWidth="1.5" opacity="0.5" />
      ))}
    </g>
  );
}

/** Le soleil, en haut à droite : un disque clair et un grand halo qui respire. */
function Sun() {
  return (
    <g>
      <defs>
        <radialGradient id="intro-soleil-halo">
          <stop offset="0%" style={{ stopColor: 'color-mix(in srgb, var(--color-reward) 45%, white)', stopOpacity: 0.9 }} />
          <stop offset="35%" style={{ stopColor: 'var(--color-reward-soft)', stopOpacity: 0.55 }} />
          <stop offset="100%" style={{ stopColor: 'var(--color-reward-soft)', stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      {/* Halo presque entier dans le cadre du dessin : son bord, transparent, ne se voit pas s'il est coupé */}
      <circle cx="314" cy="40" r="44" fill="url(#intro-soleil-halo)">
        <animate attributeName="r" dur="5s" repeatCount="indefinite" values="40;48;40" />
      </circle>
      <circle cx="314" cy="40" r="13" style={{ fill: 'color-mix(in srgb, var(--color-reward) 30%, white)' }} />
    </g>
  );
}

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
      {/* Avion et banderole avancent de gauche à droite : lentement pendant
          les 5 premières secondes (le slogan se lit dès l'ouverture), puis plus
          vite, jusqu'à 1100, très loin à droite : même sur un écran large, où le
          dessin déborde de son cadre, la banderole disparaît en entier. Elle
          reste ensuite cachée jusqu'à la fin du cycle. */}
      <animateMotion
        dur={CYCLE}
        repeatCount="indefinite"
        path="M 200 20 L 1100 6"
        keyPoints="0;0.19;1;1"
        keyTimes="0;0.4167;0.8333;1"
        calcMode="linear"
      />
      <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.04;0.83;0.84;1" />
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
        viewBox="0 0 360 285"
        preserveAspectRatio="xMidYMid meet"
        className="max-h-[46dvh] w-full"
        role="img"
        aria-label={`${slogan}. Au meeting, un spectateur photographie un avion qui passe devant la tribune ; la photo rejoint son Hangar et lui rapporte 50 points.`}
      >
        {/* Le soleil, derrière tout le reste */}
        <Sun />

        {/* Avion à banderole avec le slogan */}
        <SloganBanner slogan={slogan} />

        {/* L'avion de chasse traverse le ciel et sort à droite (0 à 6,75 s ; il
            passe devant le viseur à 3,2 s). Le tracé va loin hors du cadre : sur
            un écran large, le dessin déborde du cadre du SVG, et l'avion ne doit
            pas s'y arrêter. */}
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

        {/* Sol, tribune et spectateur : descendus de 35 (SCENE_DY) sous le ciel */}
        <g transform={`translate(0 ${SCENE_DY})`}>
          <rect x="0" y="206" width="360" height="44" rx="10" style={{ fill: GROUND }} />
          <Grandstand />

          {/* Le spectateur au premier plan, devant la tribune */}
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
        </g>

        {/* Éclair du flash, sur toute l'image */}
        <rect width="360" height="285" fill="white" opacity="0">
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" values="0;0;0.55;0;0" keyTimes="0;0.265;0.272;0.31;1" />
        </rect>

        {/* Mon Hangar : la carte n'apparaît qu'après la photo (3,6 s), en
            grandissant depuis son centre, et repart à la fin du cycle */}
        <g opacity="0" transform="translate(281 133)">
          <Show from={3.6} to={11.6} />
          <animateTransform
            attributeName="transform"
            type="scale"
            additive="sum"
            dur={CYCLE}
            repeatCount="indefinite"
            values="0.6;0.6;1.06;1;1"
            keyTimes="0;0.3;0.33;0.35;1"
          />
          <g transform="translate(-281 -133)">
            <rect x="214" y="96" width="134" height="74" rx="12" style={{ fill: 'var(--color-surface-raised)', stroke: 'var(--color-line)' }} strokeWidth="1.5" />
            <text x="226" y="115" className="font-display" fontSize="14" fontWeight="700" style={{ fill: 'var(--color-ink)' }}>MON HANGAR</text>
            {/* Deux avions déjà collectionnés, une place libre */}
            {[226, 266].map(x => (
              <g key={x}>
                <rect x={x} y="124" width="32" height="24" rx="4" style={{ fill: 'var(--color-brand-blue-soft)' }} />
                <g transform={`translate(${x + 16} 136) scale(0.7)`}><Jet fill={PALE} /></g>
              </g>
            ))}
            <rect x="306" y="124" width="32" height="24" rx="4" fill="none" style={{ stroke: 'var(--color-line)' }} strokeWidth="1.5" strokeDasharray="3 3" />
            {/* Nom de l'avion reconnu, quand la photo arrive */}
            <text x="226" y="162" fontSize="10.5" fontWeight="600" style={{ fill: 'var(--color-brand-blue)' }} opacity="0">
              <Show from={5.6} to={11.6} />
              Dassault Rafale · Or
            </text>
          </g>
        </g>

        {/* La photo prise : part du téléphone et se range dans la place libre */}
        <g opacity="0">
          <Show from={3.7} to={11.6} />
          <animateMotion
            dur={CYCLE}
            repeatCount="indefinite"
            path={`M 88 ${104 + SCENE_DY} Q 200 40 306 124`}
            keyPoints="0;0;1;1"
            keyTimes="0;0.31;0.46;1"
            calcMode="linear"
          />
          <rect width="32" height="24" rx="4" style={{ fill: 'var(--color-brand-blue-soft)', stroke: 'white' }} strokeWidth="2" />
          <g transform="translate(16 12) scale(0.7)"><Jet /></g>
        </g>

        {/* +50 pts : la récompense, au-dessus de la carte */}
        <text x="281" y="88" textAnchor="middle" className="font-display" fontSize="24" fontWeight="700" style={{ fill: 'var(--color-reward)' }} opacity="0">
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
