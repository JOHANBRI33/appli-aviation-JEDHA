/**
 * components/SkyBackground.js
 *
 * Fond ciel animé de la charte Flight Hunter.
 * À placer une fois en haut d'un écran principal (accueil, Hangar, recherche,
 * calendrier, connexion, récompense). Pas sur les fiches avion ni sur l'écran
 * d'analyse de la photo.
 *
 * Quatre couches, de l'arrière vers l'avant :
 *   1. le dégradé bleu du ciel (classe bg-sky, app/globals.css) ;
 *   2. de petits nuages lointains qui défilent de droite à gauche, sans fin ;
 *   3. les avions et les oiseaux qui passent de gauche à droite (SkyFlyers) ;
 *   4. les grands nuages, qui dérivent doucement de gauche à droite et retour.
 * Les avions passent devant les nuages lointains et derrière les grands :
 * cela donne de la profondeur.
 *
 * Si l'utilisateur a demandé moins d'animations (réglage du téléphone),
 * les grands nuages restent immobiles, les nuages lointains et les avions
 * n'apparaissent pas (motion-safe:).
 *
 * Le ciel est en position fixe, derrière le contenu : il ne bouge pas quand on
 * fait défiler la page (cette méthode marche aussi sur iPhone, contrairement à
 * background-attachment: fixed).
 *
 * Prop scene="aerodrome" (écran Mon Hangar) : ajoute en bas de l'écran un
 * décor au sol (hangars, tour de contrôle, piste : AerodromeScene).
 *
 * Utilisation :
 *   <main className="relative min-h-screen">
 *     <SkyBackground />
 *     …contenu de l'écran…
 *   </main>
 */

import SkyFlyers from './SkyFlyers';
import AerodromeScene from './AerodromeScene';

/*
 * Les 5 nuages, dans le repère du dessin (390 × 844, largeur d'un téléphone).
 * x, y, scale : position et taille ; opacity : plus bas = plus pâle ;
 * shadow : décalage de l'ombre bleutée ;
 * drift : amplitude de la dérive ; duration : durée d'un aller (secondes).
 */
const CLOUDS = [
  { x: -50, y: 64,  scale: 1,    opacity: 0.95, shadow: 6,  drift: 14, duration: 38 },
  { x: 250, y: 150, scale: 0.75, opacity: 0.9,  shadow: 8,  drift: 18, duration: 31 },
  { x: 150, y: 300, scale: 1.15, opacity: 0.7,  shadow: 5,  drift: 12, duration: 45 },
  { x: -30, y: 440, scale: 0.65, opacity: 0.5,  shadow: 9,  drift: 16, duration: 34 },
  { x: 280, y: 560, scale: 0.6,  opacity: 0.35, shadow: 10, drift: 10, duration: 41 },
];

/*
 * Les nuages lointains qui défilent de droite à gauche.
 * top : altitude (% de la hauteur de l'écran) ; width : largeur (px) ;
 * duration : durée d'une traversée (s) ; delay : négatif pour qu'ils soient
 * déjà en route à l'ouverture de l'écran, répartis sur toute la largeur.
 */
const FAR_CLOUDS = [
  { top: 5,  width: 70,  duration: 55, delay: -20, opacity: 0.6 },
  { top: 18, width: 110, duration: 75, delay: -55, opacity: 0.5 },
  { top: 33, width: 85,  duration: 65, delay: -5,  opacity: 0.45 },
  { top: 48, width: 130, duration: 90, delay: -70, opacity: 0.35 },
  { top: 62, width: 75,  duration: 60, delay: -38, opacity: 0.3 },
];

export default function SkyBackground({ scene = null }) {
  return (
    <div aria-hidden="true" className="bg-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {FAR_CLOUDS.map((cloud, index) => (
        <div
          key={index}
          className="absolute left-0 hidden motion-safe:block motion-safe:animate-cloud-cross"
          style={{
            top: `${cloud.top}%`,
            width: cloud.width,
            opacity: cloud.opacity,
            animationDuration: `${cloud.duration}s`,
            animationDelay: `${cloud.delay}s`,
          }}
        >
          <svg viewBox="0 0 200 80" className="h-auto w-full">
            <CloudShape className="fill-cloud-shadow" fillOpacity="0.5" y={6} />
            <CloudShape className="fill-cloud" />
          </svg>
        </div>
      ))}

      <SkyFlyers />

      <svg
        viewBox="0 0 390 844"
        className="absolute inset-x-0 top-0 h-auto w-full"
        fill="none"
      >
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
            <g
              opacity={cloud.opacity}
              transform={`translate(${cloud.x} ${cloud.y}) scale(${cloud.scale})`}
            >
              <CloudShape className="fill-cloud-shadow" fillOpacity="0.5" y={cloud.shadow} />
              <CloudShape className="fill-cloud" />
            </g>
          </g>
        ))}
      </svg>

      {/* Décor au sol, devant les nuages (écran Mon Hangar) */}
      {scene === 'aerodrome' && <AerodromeScene />}
    </div>
  );
}

/** Forme d'un nuage (200 × 70) : une base arrondie et quatre bosses. y : décalage vers le bas. */
function CloudShape({ y = 0, ...props }) {
  return (
    <g transform={`translate(0 ${y})`} {...props}>
      <rect x="0" y="35" width="200" height="35" rx="32" />
      <circle cx="48" cy="40" r="24" />
      <circle cx="90" cy="27" r="33" />
      <circle cx="136" cy="35" r="26" />
      <circle cx="168" cy="48" r="17" />
    </g>
  );
}
