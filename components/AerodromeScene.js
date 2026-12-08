/**
 * components/AerodromeScene.js
 *
 * Décor « au sol » du fond de l'écran Mon Hangar : en bas de l'écran, un
 * aérodrome en silhouettes simples (hangar arrondi avec un petit avion devant,
 * tour de contrôle avec sa manche à air, hangar à toit pointu avec un avion
 * dedans) posé sur un sol avec deux pistes en perspective.
 *
 * Dessins maison, en bleu nuit très pâle et en couleurs pleines (les nuages ne
 * se voient pas au travers) : c'est un décor, le texte et les
 * cartes du Hangar passent devant et restent lisibles. Rien ne bouge.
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

export default function AerodromeScene() {
  return (
    <div className="absolute inset-x-0 top-[230px] bottom-0 flex flex-col lg:top-[250px]">
      <svg
        viewBox="0 0 390 170"
        preserveAspectRatio="xMidYMax meet"
        className="h-44 w-full shrink-0 text-brand-navy lg:h-56"
        fill="currentColor"
      >
        <g style={{ fill: BUILDINGS }}>
          {/* Hangar arrondi, portes ouvertes */}
          <path d="M14 170 V112 A68 52 0 0 1 150 112 V170 Z" />
          {/* Tour de contrôle : socle, fût, cabine vitrée, antenne */}
          <rect x="214" y="142" width="62" height="28" rx="2" />
          <rect x="237" y="72" width="16" height="72" />
          <path d="M227 72 H263 L259 50 H231 Z" />
          <rect x="231" y="44" width="28" height="6" rx="2" />
          <rect x="244" y="26" width="2" height="18" />
          {/* Manche à air */}
          <rect x="196" y="128" width="2" height="42" />
          <path d="M198 128 L214 131 L214 137 L198 140 Z" />
          {/* Hangar à toit pointu */}
          <path d="M292 170 V122 L336 98 L382 122 V170 Z" />
        </g>

        {/* Ouvertures et vitres, un peu plus claires que les bâtiments */}
        <g style={{ fill: OPENINGS }}>
          <path d="M44 170 V128 H120 V170 Z" />
          <rect x="230" y="54" width="30" height="10" rx="1" />
          <rect x="222" y="150" width="10" height="8" rx="1" />
          <rect x="240" y="150" width="10" height="8" rx="1" />
          <rect x="258" y="150" width="10" height="8" rx="1" />
          <path d="M306 170 V132 H368 V170 Z" />
        </g>

        {/* Avion rangé dans le hangar pointu, et petit avion devant le hangar arrondi */}
        <g style={{ fill: PLANES }}>
          <path d="M312 158 C326 156 346 156 356 158 C360 159 362 161 362 162 C360 163 356 164 350 164 L318 164 Z" />
          <path d="M312 158 L308 149 L314 149 L322 158 Z" />
          <rect x="330" y="160" width="20" height="2.5" rx="1.2" />
          <path d="M150 164 C160 162 176 162 184 164 C187 165 188 166 188 167 C186 168 182 168 178 168 L154 168 Z" />
          <path d="M150 164 L147 157 L152 157 L158 164 Z" />
          <rect x="160" y="160" width="14" height="2" rx="1" />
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
    </svg>
  );
}
