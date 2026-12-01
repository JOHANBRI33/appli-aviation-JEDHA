/**
 * components/SkyBackground.js
 *
 * Fond ciel animé de la charte Flight Hunter.
 * À placer une fois en haut d'un écran principal (accueil, Hangar, recherche,
 * calendrier, connexion, récompense). Pas sur les fiches avion ni sur l'écran
 * d'analyse de la photo.
 *
 * Trois couches, de l'arrière vers l'avant :
 *   1. le dégradé bleu du ciel (classe bg-sky, app/globals.css) ;
 *   2. les avions et les oiseaux qui passent de temps en temps (SkyFlyers) ;
 *   3. les nuages, qui dérivent doucement de gauche à droite et retour.
 * Les avions passent donc derrière les nuages, ce qui donne de la profondeur.
 *
 * Si l'utilisateur a demandé moins d'animations (réglage du téléphone),
 * les nuages restent immobiles et aucun avion ne passe (motion-safe:).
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

export default function SkyBackground() {
  return (
    <div aria-hidden="true" className="bg-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <SkyFlyers />

      <svg
        viewBox="0 0 390 844"
        className="absolute inset-x-0 top-0 h-auto w-full"
        fill="none"
      >
        <defs>
          {/* Forme d'un nuage : une base arrondie et quatre bosses. */}
          <g id="sky-cloud">
            <rect x="0" y="35" width="200" height="35" rx="32" />
            <circle cx="48" cy="40" r="24" />
            <circle cx="90" cy="27" r="33" />
            <circle cx="136" cy="35" r="26" />
            <circle cx="168" cy="48" r="17" />
          </g>
        </defs>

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
              <use href="#sky-cloud" className="fill-cloud-shadow" fillOpacity="0.5" y={cloud.shadow} />
              <use href="#sky-cloud" className="fill-cloud" />
            </g>
          </g>
        ))}
      </svg>
    </div>
  );
}
