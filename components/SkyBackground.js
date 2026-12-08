/**
 * components/SkyBackground.js
 *
 * Fond ciel animé de la charte Flight Hunter.
 * À placer une fois en haut d'un écran principal (accueil, Hangar, recherche,
 * calendrier, connexion, récompense). Pas sur les fiches avion ni sur l'écran
 * d'analyse de la photo.
 *
 * Nuages réalistes (cumulus) : 4 dessins dans public/nuages/nuage-1.svg à
 * nuage-4.svg, plus nuage-5.svg, un nuage plat sans tour (nuage moyen en haut à droite et
 * petits nuages lointains). Chaque dessin est un groupe de bosses déformées par un filtre
 * SVG (feTurbulence + feDisplacementMap, bords effilochés), blanc éclatant en
 * haut et gris-bleu en dessous. Ils sont affichés en <img> : le navigateur
 * calcule le filtre une seule fois, puis les nuages bougent avec de simples
 * transform (fluide sur téléphone).
 *
 * Profondeur, de l'arrière vers l'avant :
 *   1. le dégradé bleu du ciel (classe bg-sky, app/globals.css) ;
 *   2. de petits nuages lointains, flous et pâles, qui défilent de droite à
 *      gauche sans fin ;
 *   3. les avions et les oiseaux qui passent (SkyFlyers) ;
 *   4. des nuages moyens, plus petits et plus pâles ;
 *   5. de grands nuages nets, devant.
 * Les couches 4 et 5 dérivent de gauche à droite et retour, en montant un peu
 * et en gonflant légèrement à mi-chemin ; les grands nuages, plus proches,
 * bougent plus et plus vite.
 *
 * Si l'utilisateur a demandé moins d'animations (réglage du téléphone), les
 * nuages restent immobiles ; les nuages lointains et les avions n'apparaissent pas.
 *
 * Prop flyers={false} : pas d'avions qui passent (écran Calendrier, qui a sa
 * propre voltige, AirshowSky).
 *
 * Prop scene="aerodrome" (écran Mon Hangar) : ajoute un décor au sol
 * (hangars, tour de contrôle, piste : AerodromeScene), devant les nuages.
 *
 * Le ciel est en position fixe, derrière le contenu : il ne bouge pas quand on
 * fait défiler la page.
 */

import SkyFlyers from './SkyFlyers';
import AerodromeScene from './AerodromeScene';

/*
 * Nuages posés sur l'écran. Positions et tailles en vw (1vw = 1 % de la
 * largeur de l'écran) pour garder la même composition sur tous les téléphones.
 * img : numéro du dessin (1 à 5) ; opacity : plus loin = plus pâle ;
 * blur : flou en px (nuages lointains) ; drift : dérive de côté (px) ;
 * rise : montée au milieu du trajet (px) ; grow : le nuage gonfle un peu
 * (1.05 = 5 % plus grand) ; duration : durée d'un aller (s).
 * Classés du plus loin au plus proche (les derniers sont dessinés devant).
 */
const CLOUDS = [
  // Nuages moyens, au loin
  { img: 5, left: 59,  top: 5,   width: 38, opacity: 0.75, blur: 0, drift: 20, rise: 3, grow: 1.02, duration: 40 },
  { img: 2, left: 40,  top: 64,  width: 50, opacity: 0.6,  blur: 0, drift: 24, rise: 4, grow: 1.02, duration: 46 },
  { img: 1, left: 46,  top: 120, width: 56, opacity: 0.55, blur: 0, drift: 20, rise: 3, grow: 1.02, duration: 42 },
  // Grands nuages, devant : ils bougent plus (plus proches, donc plus vite)
  { img: 1, left: -15, top: 10,  width: 77, opacity: 1,    blur: 0, drift: 60, rise: 10, grow: 1.05, duration: 26 },
  { img: 3, left: 44,  top: 36,  width: 70, opacity: 0.97, blur: 0, drift: 70, rise: 12, grow: 1.06, duration: 22 },
  { img: 2, left: -13, top: 90,  width: 60, opacity: 0.85, blur: 0, drift: 50, rise: 8,  grow: 1.04, duration: 30 },
];

/*
 * Petits nuages lointains qui défilent de droite à gauche sans fin.
 * top : altitude (% de la hauteur de l'écran) ; width : largeur (px) ;
 * delay négatif : déjà en route à l'ouverture, répartis sur toute la largeur.
 */
const FAR_CLOUDS = [
  { top: 12, width: 90,  duration: 70, delay: -20, opacity: 0.55 },
  { top: 30, width: 120, duration: 90, delay: -60, opacity: 0.45 },
  { top: 46, width: 80,  duration: 65, delay: -8,  opacity: 0.45 },
  { top: 62, width: 110, duration: 85, delay: -45, opacity: 0.35 },
];

export default function SkyBackground({ scene = null, flyers = true }) {
  return (
    <div aria-hidden="true" className="bg-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Petits nuages lointains, flous */}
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
          {/* eslint-disable-next-line @next/next/no-img-element -- décor SVG local, pas besoin de next/image */}
          <img src="/nuages/nuage-5.svg" alt="" className="h-auto w-full blur-[0.5px]" draggable={false} />
        </div>
      ))}

      {flyers && <SkyFlyers />}

      {/* Nuages, du plus loin au plus proche */}
      {CLOUDS.map((cloud, index) => (
        // eslint-disable-next-line @next/next/no-img-element -- décor SVG local, pas besoin de next/image
        <img
          key={index}
          src={`/nuages/nuage-${cloud.img}.svg`}
          alt=""
          draggable={false}
          className="absolute h-auto max-w-none motion-safe:animate-cloud-drift"
          style={{
            left: `${cloud.left}vw`,
            top: `${cloud.top}vw`,
            width: `${cloud.width}vw`,
            opacity: cloud.opacity,
            filter: cloud.blur ? `blur(${cloud.blur}px)` : undefined,
            '--drift': `${cloud.drift}px`,
            '--rise': `${cloud.rise}px`,
            '--grow': cloud.grow,
            animationDuration: `${cloud.duration}s`,
            // Départs décalés : les nuages ne bougent pas tous ensemble.
            animationDelay: `-${index * 7}s`,
          }}
        />
      ))}

      {/* Décor au sol, devant les nuages (écran Mon Hangar) */}
      {scene === 'aerodrome' && <AerodromeScene />}
    </div>
  );
}
