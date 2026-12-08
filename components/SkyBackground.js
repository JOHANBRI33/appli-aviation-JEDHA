/**
 * components/SkyBackground.js
 *
 * Fond ciel animé de la charte Flight Hunter.
 * À placer une fois en haut d'un écran principal (accueil, Hangar, recherche,
 * calendrier, connexion, récompense). Pas sur les fiches avion ni sur l'écran
 * d'analyse de la photo.
 *
 * Nuages en volume, style bande dessinée : chaque nuage a une silhouette
 * bleutée (son ombre, couleur cloud-shadow) et, par-dessus, des bosses
 * blanches un peu remontées. Il reste un liseré bleuté sous chaque bosse :
 * c'est ce qui donne le relief, sans flou ni dégradé.
 *
 * Profondeur, de l'arrière vers l'avant :
 *   1. le dégradé bleu du ciel (classe bg-sky, app/globals.css) ;
 *   2. de longues traînées fines, au loin, qui défilent de droite à gauche ;
 *   3. les avions et les oiseaux qui passent (SkyFlyers) ;
 *   4. des nuages moyens, plus petits et plus pâles ;
 *   5. de grands nuages bien dessinés, devant.
 * Les couches 4 et 5 dérivent doucement de gauche à droite et retour.
 *
 * Si l'utilisateur a demandé moins d'animations (réglage du téléphone), les
 * nuages restent immobiles ; les traînées et les avions n'apparaissent pas.
 *
 * Le ciel est en position fixe, derrière le contenu : il ne bouge pas quand on
 * fait défiler la page (cette méthode marche aussi sur iPhone, contrairement à
 * background-attachment: fixed).
 *
 * Utilisation :
 *   <main className="relative min-h-screen">
 *     <SkyBackground />
 *     …contenu de l'écran…
 *   </main>
 */

import SkyFlyers from './SkyFlyers';

/*
 * Formes des nuages, dans un repère d'environ 230 × 110.
 * shade : les cercles de la silhouette (couleur ombre) ;
 * light : les bosses blanches, plus petites et un peu plus haut ;
 * base  : la base plate du nuage { x, y, width, height }.
 */
const SHAPES = {
  // Cumulus large et bas
  large: {
    shade: [[40, 62, 26], [78, 46, 34], [122, 34, 40], [166, 48, 32], [200, 64, 22]],
    light: [[36, 56, 21], [72, 40, 29], [116, 27, 34], [158, 41, 26], [192, 58, 16], [96, 58, 22], [140, 60, 20], [58, 66, 14]],
    base: { x: 18, y: 58, width: 200, height: 30 },
  },
  // Cumulus qui monte, plus de bosses
  tall: {
    shade: [[50, 80, 30], [90, 58, 38], [124, 36, 32], [156, 60, 34], [190, 80, 24], [72, 92, 22]],
    light: [[46, 74, 24], [86, 51, 32], [120, 29, 26], [150, 53, 28], [184, 74, 18], [106, 78, 22], [66, 86, 15], [136, 80, 16]],
    base: { x: 26, y: 80, width: 186, height: 26 },
  },
  // Petit nuage
  small: {
    shade: [[34, 40, 18], [62, 30, 24], [94, 38, 20], [118, 46, 14]],
    light: [[31, 35, 14], [59, 25, 19], [90, 33, 15], [114, 42, 10], [74, 44, 13]],
    base: { x: 18, y: 40, width: 112, height: 18 },
  },
};

/*
 * Nuages posés dans le repère du dessin (390 × 844, largeur d'un téléphone).
 * x, y, scale : position et taille ; opacity : plus loin = plus pâle ;
 * drift : amplitude de la dérive (px) ; duration : durée d'un aller (s).
 * Classés du plus loin au plus proche (les derniers sont dessinés devant).
 */
const CLOUDS = [
  // Nuages moyens, au loin
  { shape: 'small', x: 268, y: 36,  scale: 0.8,  opacity: 0.75, drift: 10, duration: 44 },
  { shape: 'large', x: 150, y: 250, scale: 0.55, opacity: 0.6,  drift: 12, duration: 50 },
  { shape: 'small', x: 20,  y: 470, scale: 0.7,  opacity: 0.55, drift: 10, duration: 46 },
  { shape: 'tall',  x: 250, y: 600, scale: 0.5,  opacity: 0.45, drift: 12, duration: 52 },
  // Grands nuages, devant
  { shape: 'large', x: -48, y: 70,  scale: 1.1,  opacity: 1,    drift: 14, duration: 38 },
  { shape: 'tall',  x: 196, y: 150, scale: 0.95, opacity: 0.97, drift: 18, duration: 31 },
  { shape: 'tall',  x: -40, y: 330, scale: 0.85, opacity: 0.85, drift: 12, duration: 42 },
  { shape: 'large', x: 170, y: 440, scale: 0.8,  opacity: 0.7,  drift: 16, duration: 35 },
];

/*
 * Traînées fines, au loin, qui défilent de droite à gauche sans fin.
 * top : altitude (% de la hauteur de l'écran) ; width : largeur (px) ;
 * duration : durée d'une traversée (s) ; delay : négatif pour qu'elles soient
 * déjà en route à l'ouverture de l'écran, réparties sur toute la largeur.
 */
const WISPS = [
  { top: 13, width: 120, duration: 70, delay: -20, opacity: 0.75 },
  { top: 27, width: 170, duration: 90, delay: -60, opacity: 0.6 },
  { top: 41, width: 100, duration: 65, delay: -8,  opacity: 0.6 },
  { top: 55, width: 150, duration: 85, delay: -45, opacity: 0.5 },
  { top: 68, width: 90,  duration: 60, delay: -30, opacity: 0.45 },
  { top: 80, width: 130, duration: 80, delay: -70, opacity: 0.4 },
];

export default function SkyBackground() {
  return (
    <div aria-hidden="true" className="bg-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Traînées lointaines */}
      {WISPS.map((wisp, index) => (
        <div
          key={index}
          className="absolute left-0 hidden motion-safe:block motion-safe:animate-cloud-cross"
          style={{
            top: `${wisp.top}%`,
            width: wisp.width,
            opacity: wisp.opacity,
            animationDuration: `${wisp.duration}s`,
            animationDelay: `${wisp.delay}s`,
          }}
        >
          <Wisp />
        </div>
      ))}

      <SkyFlyers />

      {/* Nuages en volume, du plus loin au plus proche */}
      <svg viewBox="0 0 390 844" className="absolute inset-x-0 top-0 h-auto w-full" fill="none">
        {CLOUDS.map((cloud, index) => (
          // Le <g> extérieur dérive (animation CSS), l'intérieur place le nuage.
          <g
            key={index}
            className="motion-safe:animate-cloud-drift"
            style={{
              '--drift': `${cloud.drift}px`,
              animationDuration: `${cloud.duration}s`,
              // Départs décalés : les nuages ne bougent pas tous ensemble.
              animationDelay: `-${index * 7}s`,
            }}
          >
            <g opacity={cloud.opacity} transform={`translate(${cloud.x} ${cloud.y}) scale(${cloud.scale})`}>
              <Cloud shape={SHAPES[cloud.shape]} />
            </g>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Un nuage : silhouette bleutée, puis bosses blanches par-dessus. */
function Cloud({ shape }) {
  const { shade, light, base } = shape;
  return (
    <>
      <g className="fill-cloud-shadow">
        {shade.map(([cx, cy, r]) => <circle key={`o${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}
        <rect x={base.x} y={base.y} width={base.width} height={base.height} rx={base.height / 2} />
      </g>
      <g className="fill-cloud">
        {light.map(([cx, cy, r]) => <circle key={`l${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}
      </g>
    </>
  );
}

/** Traînée fine : un long nuage plat, bleuté dessous, blanc dessus. */
function Wisp() {
  return (
    <svg viewBox="0 0 200 30" className="h-auto w-full">
      <g className="fill-cloud-shadow">
        <ellipse cx="100" cy="20" rx="98" ry="7" />
        <ellipse cx="70" cy="15" rx="40" ry="8" />
        <ellipse cx="132" cy="16" rx="34" ry="7" />
      </g>
      <g className="fill-cloud">
        <ellipse cx="96" cy="17" rx="88" ry="5" />
        <ellipse cx="68" cy="12" rx="34" ry="6" />
        <ellipse cx="128" cy="13" rx="28" ry="5" />
      </g>
    </svg>
  );
}
