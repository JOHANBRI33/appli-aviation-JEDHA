/**
 * components/AerodromeScene.js
 *
 * Décor « au sol » du fond de l'écran Mon Hangar : en bas de l'écran, un
 * aérodrome en silhouettes simples (hangar arrondi avec un petit avion devant,
 * tour de contrôle avec sa manche à air, hangar à toit pointu avec un avion
 * dedans) posé sur un sol avec deux pistes en perspective.
 *
 * Dessins maison, en bleu nuit très pâle et en couleurs pleines (les nuages ne
 * se voient pas au travers), avec des contours plus foncés et des détails
 * (nervures de la voûte, bardage, portes coulissantes et leur rail, enseigne
 * « HANGAR 1 », vitres et rambarde de la tour, feu de l'antenne, manche à air
 * rayée, hublots et roues des avions, buissons) : c'est un décor, le texte et
 * les cartes du Hangar passent devant et restent lisibles. Seuls les feux de
 * bord de la piste bougent : ils s'allument du bas vers le haut, en boucle.
 * Utilisé par SkyBackground (prop scene="aerodrome"), jamais seul.
 *
 * La scène est posée derrière les badges quand on ouvre le Hangar : le haut du
 * dessin à 230 px du haut de l'écran (250 px sur ordinateur), ce qui met la
 * ligne du sol juste sous la rangée des badges (position en px et non en % de
 * la hauteur : le contenu du Hangar, lui, ne dépend pas de la hauteur de l'écran) ; en dessous, le sol, d'une couleur pleine, remplit
 * tout le bas de l'écran (barre de navigation comprise) avec deux pistes vues
 * en perspective (axe en tirets, bandes du seuil) et cache les nuages.
 */

// Sol et piste : bleu nuit mélangé au fond de l'écran, en couleur pleine
const GROUND = 'color-mix(in srgb, var(--color-brand-navy) 10%, var(--color-surface))';
const GROUND_RUNWAY = 'color-mix(in srgb, var(--color-brand-navy) 16%, var(--color-surface))';
// Bâtiments, ouvertures et avions : couleurs pleines aussi (rien ne transparaît)
const BUILDINGS = 'color-mix(in srgb, var(--color-brand-navy) 24%, var(--color-surface))';
const OPENINGS = 'color-mix(in srgb, var(--color-brand-navy) 8%, var(--color-surface))';
const RUNWAY = 'color-mix(in srgb, var(--color-brand-navy) 20%, var(--color-surface))';
const PLANES = 'color-mix(in srgb, var(--color-brand-navy) 40%, var(--color-surface))';
// Contours et détails (nervures, montants, vitres) : un bleu nuit un peu plus soutenu
const OUTLINE = 'color-mix(in srgb, var(--color-brand-navy) 42%, var(--color-surface))';
const DETAIL = 'color-mix(in srgb, var(--color-brand-navy) 32%, var(--color-surface))';
// Manche à air rayée (rouge et blanc dans la réalité : ici orange pâle de la charte)
const SOCK = 'color-mix(in srgb, var(--color-reward) 45%, var(--color-surface))';

export default function AerodromeScene() {
  return (
    <div className="absolute inset-x-0 top-[230px] bottom-0 flex flex-col lg:top-[250px]">
      <svg
        viewBox="0 0 390 170"
        preserveAspectRatio="xMidYMax meet"
        className="h-44 w-full shrink-0 text-brand-navy lg:h-56"
        fill="currentColor"
      >
        {/* Bâtiments, avec un contour plus foncé */}
        <g style={{ fill: BUILDINGS, stroke: OUTLINE }} strokeWidth="1.2" strokeLinejoin="round">
          {/* Hangar arrondi */}
          <path d="M14 170 V112 A68 52 0 0 1 150 112 V170 Z" />
          {/* Tour de contrôle : socle, fût, cabine vitrée, toit, antenne */}
          <rect x="214" y="142" width="62" height="28" rx="2" />
          <rect x="237" y="72" width="16" height="72" />
          <path d="M227 72 H263 L259 50 H231 Z" />
          <rect x="229" y="44" width="32" height="6" rx="2" />
          <rect x="244" y="26" width="2" height="18" />
          {/* Mât de la manche à air */}
          <rect x="196" y="128" width="2" height="42" />
          {/* Hangar à toit pointu, avec un débord de toit */}
          <path d="M292 170 V122 L336 98 L382 122 V170 Z" />
          <path d="M288 124 L336 96 L386 124" fill="none" strokeWidth="2.2" strokeLinecap="round" />
        </g>

        {/* Détails des bâtiments : nervures, bardage, montants, rambarde */}
        <g fill="none" style={{ stroke: DETAIL }} strokeWidth="1" strokeLinecap="round">
          {/* Hangar arrondi : nervures de la voûte (arcs plus petits) et bardage vertical */}
          <path d="M28 112 A54 41 0 0 1 136 112" />
          <path d="M42 112 A40 30 0 0 1 122 112" />
          {[22, 30, 38, 126, 134, 142].map(x => <path key={x} d={`M${x} 118 V168`} />)}
          {/* Tour : bandes du fût, montants des vitres, rambarde du balcon */}
          {[90, 108, 126].map(y => <path key={y} d={`M237 ${y} H253`} />)}
          {[238, 245, 252].map(x => <path key={x} d={`M${x} 54 V64`} />)}
          <path d="M225 72 H265" strokeWidth="1.6" />
          {[228, 236, 244, 254, 262].map(x => <path key={x} d={`M${x} 72 V76`} />)}
          {/* Hangar pointu : fermes du pignon et bardage */}
          <path d="M336 100 V120 M318 110 L336 120 L354 110" />
          {[298, 376].map(x => <path key={x} d={`M${x} 128 V168`} />)}
          {/* Bordure du sol */}
          <path d="M0 169.5 H390" style={{ stroke: OUTLINE }} />
        </g>

        {/* Ouvertures et vitres, un peu plus claires que les bâtiments */}
        <g style={{ fill: OPENINGS, stroke: OUTLINE }} strokeWidth="1">
          <path d="M44 170 V128 H120 V170 Z" />
          <rect x="230" y="54" width="30" height="10" rx="1" />
          <rect x="222" y="150" width="10" height="8" rx="1" />
          <rect x="240" y="150" width="10" height="8" rx="1" />
          <rect x="258" y="150" width="10" height="8" rx="1" />
          <path d="M306 170 V132 H368 V170 Z" />
          {/* Petites fenêtres hautes du hangar pointu */}
          {[312, 326, 340, 354].map(x => <rect key={x} x={x} y="124" width="8" height="4" rx="0.8" />)}
        </g>

        {/* Portes coulissantes à moitié ouvertes, avec leur rail en haut */}
        <g style={{ fill: BUILDINGS, stroke: OUTLINE }} strokeWidth="1">
          <rect x="44" y="128" width="16" height="42" />
          <rect x="104" y="128" width="16" height="42" />
          <rect x="306" y="132" width="12" height="38" />
        </g>
        <g fill="none" style={{ stroke: DETAIL }} strokeWidth="0.8">
          {[48, 52, 56, 108, 112, 116, 310, 314].map(x => <path key={x} d={`M${x} ${x > 300 ? 134 : 130} V168`} />)}
          <path d="M40 127 H124 M302 131 H372" strokeWidth="1.6" style={{ stroke: OUTLINE }} />
        </g>

        {/* Enseigne du hangar arrondi */}
        <rect x="58" y="96" width="48" height="11" rx="2" style={{ fill: OPENINGS, stroke: OUTLINE }} strokeWidth="1" />
        <text x="82" y="104.3" textAnchor="middle" fontSize="7" fontWeight="700" letterSpacing="0.8" style={{ fill: OUTLINE }}>
          HANGAR 1
        </text>

        {/* Manche à air rayée, gonflée par le vent */}
        <path d="M198 128 L214 131 L214 137 L198 140 Z" style={{ fill: SOCK, stroke: OUTLINE }} strokeWidth="1" />
        <path d="M203 129 V139 M208 130 V138" style={{ stroke: 'var(--color-surface-raised)' }} strokeWidth="2.5" />
        {/* Feu rouge en haut de l'antenne */}
        <circle cx="245" cy="25" r="2" style={{ fill: 'color-mix(in srgb, var(--color-danger) 55%, var(--color-surface))' }} />

        {/* Avions : celui rangé dans le hangar pointu, et le petit devant le hangar
            arrondi (hublot, roues, hélice) */}
        <g style={{ fill: PLANES, stroke: OUTLINE }} strokeWidth="0.8" strokeLinejoin="round">
          <path d="M312 158 C326 156 346 156 356 158 C360 159 362 161 362 162 C360 163 356 164 350 164 L318 164 Z" />
          <path d="M312 158 L308 149 L314 149 L322 158 Z" />
          <rect x="330" y="160" width="20" height="2.5" rx="1.2" />
          <path d="M150 164 C160 162 176 162 184 164 C187 165 188 166 188 167 C186 168 182 168 178 168 L154 168 Z" />
          <path d="M150 164 L147 157 L152 157 L158 164 Z" />
          <rect x="160" y="160" width="14" height="2" rx="1" />
        </g>
        <g style={{ fill: OPENINGS }}>
          <path d="M349 158.2 Q353 158.4 356 160 L349 160 Z" />
          <path d="M177 163.8 Q181 164 183.5 165.5 L177 165.5 Z" />
        </g>
        <g style={{ fill: OUTLINE }}>
          <circle cx="166" cy="169" r="1.4" />
          <circle cx="182" cy="169" r="1.4" />
          <rect x="188.3" y="162.5" width="1.2" height="9" rx="0.6" />
        </g>

        {/* Petits buissons au pied des bâtiments */}
        <g style={{ fill: DETAIL }}>
          <path d="M2 170 Q4 162 9 164 Q12 159 16 165 L16 170 Z" />
          <path d="M276 170 Q279 163 284 165 Q287 161 291 166 L291 170 Z" />
          <path d="M383 170 Q385 164 388 165 L390 170 Z" />
        </g>
      </svg>

      {/* Sol avec des pistes en perspective, jusqu'en bas de l'écran (RunwaysInPerspective) */}
      <RunwaysInPerspective />
    </div>
  );
}

/*
 * Pistes vues depuis le bord du terrain : elles partent du bas de l'écran et
 * se rétrécissent vers l'horizon (point de fuite au-dessus du dessin).
 * Repère 390 × 400 ; « slice » : le dessin remplit toute la zone, quitte à
 * couper un peu les côtés ou le bas selon l'écran.
 */
const VIEW_H = 400;

// Point de fuite et largeur de la piste principale en bas du dessin
const MAIN = { vx: 195, vy: -60, left: 105, right: 285 };
// Seconde piste, à gauche, qui file en biais vers un autre point de fuite
const SECOND = { vx: 330, vy: -70, left: -70, right: 40 };

/** x d'un bord de piste à la hauteur y (droite entre le point de fuite et le bas). */
function edgeX(runway, bottomX, y) {
  return runway.vx + (bottomX - runway.vx) * ((y - runway.vy) / (VIEW_H - runway.vy));
}

/** Contour d'une piste, de l'horizon (y = 0) jusqu'en bas. */
function runwayPoints(runway) {
  return [
    [edgeX(runway, runway.left, 0), 0],
    [edgeX(runway, runway.right, 0), 0],
    [runway.right, VIEW_H],
    [runway.left, VIEW_H],
  ].map(([x, y]) => `${x.toFixed(1)},${y}`).join(' ');
}

/** Tirets de l'axe : de plus en plus longs et larges en se rapprochant. */
function centerDashes(runway) {
  const middle = (runway.left + runway.right) / 2;
  const dashes = [];
  let y = 6;
  let length = 5;
  while (y < VIEW_H - 50) {
    const scale = (y - runway.vy) / (VIEW_H - runway.vy);
    const x1 = edgeX(runway, middle, y);
    const x2 = edgeX(runway, middle, y + length);
    dashes.push({ x1, y1: y, x2, y2: y + length, width: 1 + 4 * scale });
    y += length * 2.1;
    length *= 1.32;
  }
  return dashes;
}

/** Bandes blanches du seuil de piste (« piano »), tout en bas de la piste principale. */
function thresholdBars(runway) {
  const bars = [];
  const top = VIEW_H - 34;
  const count = 8;
  for (let i = 0; i < count; i++) {
    // Chaque bande occupe une tranche de la largeur, avec un vide entre deux
    const a = runway.left + 12 + ((runway.right - runway.left - 24) * i) / count;
    const b = a + (runway.right - runway.left - 24) / count - 6;
    bars.push(
      [[edgeX(runway, a, top), top], [edgeX(runway, b, top), top], [b, VIEW_H - 6], [a, VIEW_H - 6]]
        .map(([x, y]) => `${x.toFixed(1)},${y}`).join(' ')
    );
  }
  return bars;
}

/*
 * Feux de bord de piste : une rangée de petites lampes de chaque côté de la
 * piste principale, plus petites et plus serrées vers l'horizon. Elles
 * s'allument l'une après l'autre du bas vers le haut, en boucle (comme les
 * feux à éclats d'une approche) : chaque paire a un retard un peu plus grand
 * que celle d'en dessous. Animation CSS (animate-runway-chase) avec
 * motion-safe: : si l'utilisateur a demandé moins d'animations, elles
 * restent simplement allumées.
 */
const LIGHT_CYCLE_S = 2.4;

function edgeLights(runway) {
  const lights = [];
  let y = 10;
  let gap = 9;
  while (y < VIEW_H - 8) {
    const scale = (y - runway.vy) / (VIEW_H - runway.vy);
    const inset = 3 + 5 * scale;
    lights.push({
      y,
      left: edgeX(runway, runway.left, y) + inset,
      right: edgeX(runway, runway.right, y) - inset,
      r: 1.3 + 3 * scale,
    });
    y += gap;
    gap *= 1.18;
  }
  // Retard : la lampe du bas s'allume la première, puis on remonte vers l'horizon
  return lights.map((light, i) => ({
    ...light,
    delay: ((lights.length - 1 - i) * LIGHT_CYCLE_S) / lights.length,
  }));
}

const LIGHT = 'color-mix(in srgb, var(--color-reward) 40%, white)';
const LIGHT_GLOW = 'color-mix(in srgb, var(--color-reward) 35%, white)';

function RunwayLights() {
  return edgeLights(MAIN).flatMap(light => [light.left, light.right].map((x, side) => (
    <g
      key={`${light.y}-${side}`}
      className="motion-safe:animate-runway-chase"
      style={{ animationDelay: `${light.delay.toFixed(2)}s` }}
    >
      {/* Halo autour de la lampe, puis la lampe elle-même */}
      <circle cx={x.toFixed(1)} cy={light.y.toFixed(1)} r={(light.r * 2.6).toFixed(1)} style={{ fill: LIGHT_GLOW }} opacity="0.5" />
      <circle cx={x.toFixed(1)} cy={light.y.toFixed(1)} r={light.r.toFixed(1)} style={{ fill: LIGHT }} />
    </g>
  )));
}

function RunwaysInPerspective() {
  return (
    <svg
      viewBox={`0 0 390 ${VIEW_H}`}
      preserveAspectRatio="xMidYMin slice"
      className="w-full flex-1"
      aria-hidden="true"
    >
      <rect width="390" height={VIEW_H} style={{ fill: GROUND }} />

      {[SECOND, MAIN].map((runway, index) => (
        <g key={index}>
          <polygon points={runwayPoints(runway)} style={{ fill: RUNWAY }} />
          {centerDashes(runway).map((dash, i) => (
            <line
              key={i}
              x1={dash.x1} y1={dash.y1} x2={dash.x2} y2={dash.y2}
              strokeWidth={dash.width}
              style={{ stroke: 'var(--color-cloud)' }}
              opacity="0.8"
            />
          ))}
        </g>
      ))}

      {thresholdBars(MAIN).map((points, i) => (
        <polygon key={i} points={points} style={{ fill: 'var(--color-cloud)' }} opacity="0.8" />
      ))}

      <RunwayLights />
    </svg>
  );
}
