/**
 * components/AerodromeScene.js
 *
 * Décor « au sol » du fond de l'écran Mon Hangar : en bas de l'écran, un
 * aérodrome en silhouettes simples (hangar arrondi avec un petit avion devant,
 * tour de contrôle avec sa manche à air, hangar à toit pointu avec un avion
 * dedans) posé sur une bande de sol avec une piste.
 *
 * Dessins maison, en bleu nuit très pâle et en couleurs pleines (les nuages ne
 * se voient pas au travers) : c'est un décor, le texte et les
 * cartes du Hangar passent devant et restent lisibles. Rien ne bouge.
 * Utilisé par SkyBackground (prop scene="aerodrome"), jamais seul.
 *
 * La scène est posée au niveau des badges quand on ouvre le Hangar ; le sol,
 * d'une couleur pleine, remplit ensuite tout le bas de l'écran (barre de
 * navigation comprise) et cache les nuages qui passent derrière.
 */

// Sol et piste : bleu nuit mélangé au fond de l'écran, en couleur pleine
const GROUND = 'color-mix(in srgb, var(--color-brand-navy) 10%, var(--color-surface))';
const GROUND_RUNWAY = 'color-mix(in srgb, var(--color-brand-navy) 16%, var(--color-surface))';
// Bâtiments, ouvertures et avions : couleurs pleines aussi (rien ne transparaît)
const BUILDINGS = 'color-mix(in srgb, var(--color-brand-navy) 24%, var(--color-surface))';
const OPENINGS = 'color-mix(in srgb, var(--color-brand-navy) 8%, var(--color-surface))';
const PLANES = 'color-mix(in srgb, var(--color-brand-navy) 40%, var(--color-surface))';

export default function AerodromeScene() {
  return (
    <div className="absolute inset-x-0 top-[38vh] bottom-0 flex flex-col">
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

      {/* Sol et piste : bande avec les tirets de la piste, puis le sol jusqu'en bas */}
      {/* Couleurs pleines (pas de transparence) : les nuages ne se voient pas au travers */}
      <div className="relative h-5 shrink-0" style={{ backgroundColor: GROUND_RUNWAY }}>
        <span
          className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 opacity-70"
          style={{
            backgroundImage: 'repeating-linear-gradient(to right, var(--color-cloud) 0 18px, transparent 18px 34px)',
          }}
        />
      </div>
      <div className="flex-1" style={{ backgroundColor: GROUND }} />
    </div>
  );
}
