/**
 * components/CaptainHunter.js — Capitaine Hunter, l'avatar du Copilote (chatbot n8n)
 *
 * Dessin validé par l'équipe le 11/12/2026 : casque de pilote bleu nuit avec
 * une bande bleue, yeux lumineux dans la visière, masque à oxygène avec la
 * bouche, micro fixé au protège-oreille droit, veste de pilote bleue.
 *
 * Trois états (prop state), animés en CSS (classes captain-* de app/globals.css) :
 *   - 'ecoute'    : la tête bouge un peu, les yeux regardent autour et clignent ;
 *   - 'reflechit' : la tête penche, trois points clignotent sur le masque ;
 *   - 'parle'     : la tête bouge plus vite, yeux rieurs, la bouche s'ouvre.
 * Rien ne bouge si l'utilisateur a demandé moins d'animations, ou avec
 * animated={false} (petits avatars des messages).
 *
 * Couleurs : uniquement les jetons de la charte (var(--color-…)), mélangés
 * avec color-mix pour les reflets et les ombres.
 *
 * Props :
 *   state     {'ecoute'|'reflechit'|'parle'}  état affiché (défaut 'ecoute')
 *   size      {number}   largeur en px (défaut 96)
 *   headOnly  {boolean}  cadrer sur la tête (ronds des messages et du bouton)
 *   animated  {boolean}  animations (défaut true)
 *   className {string}
 *
 * Décoratif (aria-hidden) : le texte autour dit toujours « Copilote ».
 */

import { useId } from 'react';

// Couleurs du dessin, toutes tirées des jetons de la charte
const NAVY = 'var(--color-brand-navy)';
const BLUE = 'var(--color-brand-blue)';
const CYAN = 'var(--color-brand-cyan)';
const WHITE = 'var(--color-surface-raised)';
const mix = (color, percent, other = WHITE) => `color-mix(in srgb, ${color} ${percent}%, ${other})`;
const DARK = mix(NAVY, 70, 'black');        // ombres les plus fortes
const METAL = mix('var(--color-ink-muted)', 45);
const METAL_DARK = mix('var(--color-ink-muted)', 85);
const VISOR = mix(NAVY, 80, 'black');

export default function CaptainHunter({ state = 'ecoute', size = 96, headOnly = false, animated = true, className = '' }) {
  // Identifiants uniques : plusieurs avatars peuvent être dans la même page
  const uid = useId().replace(/:/g, '');
  const id = name => `ch-${uid}-${name}`;
  const url = name => `url(#${id(name)})`;

  const viewBox = headOnly ? '26 34 188 188' : '0 0 240 280';
  const height = headOnly ? size : Math.round((size * 280) / 240);

  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={height}
      aria-hidden="true"
      data-state={state}
      className={`captain ${animated ? 'captain-animated' : ''} ${className}`}
    >
      <defs>
        <radialGradient id={id('shell')} cx=".32" cy=".22" r=".9">
          <stop offset="0" style={{ stopColor: mix(NAVY, 70) }} />
          <stop offset=".45" style={{ stopColor: NAVY }} />
          <stop offset="1" style={{ stopColor: DARK }} />
        </radialGradient>
        <linearGradient id={id('pod')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: mix(NAVY, 85) }} />
          <stop offset="1" style={{ stopColor: DARK }} />
        </linearGradient>
        <linearGradient id={id('metal')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: mix('var(--color-ink-muted)', 8) }} />
          <stop offset=".5" style={{ stopColor: METAL }} />
          <stop offset="1" style={{ stopColor: METAL_DARK }} />
        </linearGradient>
        <linearGradient id={id('visor')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: mix(NAVY, 85) }} />
          <stop offset=".55" style={{ stopColor: VISOR }} />
          <stop offset="1" style={{ stopColor: mix(NAVY, 90) }} />
        </linearGradient>
        <linearGradient id={id('mask')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--color-surface)' }} />
          <stop offset="1" style={{ stopColor: METAL }} />
        </linearGradient>
        <radialGradient id={id('eye')}>
          <stop offset="0" style={{ stopColor: mix(CYAN, 25) }} />
          <stop offset=".5" style={{ stopColor: CYAN, stopOpacity: 0.9 }} />
          <stop offset="1" style={{ stopColor: CYAN, stopOpacity: 0 }} />
        </radialGradient>
        <linearGradient id={id('jacket')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--color-brand-blue-strong)' }} />
          <stop offset=".3" style={{ stopColor: BLUE }} />
          <stop offset=".55" style={{ stopColor: mix(BLUE, 82) }} />
          <stop offset=".8" style={{ stopColor: BLUE }} />
          <stop offset="1" style={{ stopColor: 'var(--color-brand-blue-strong)' }} />
        </linearGradient>
        <clipPath id={id('visorClip')}>
          <path d="M54 98 Q120 72 186 98 Q194 128 180 150 Q120 166 60 150 Q46 128 54 98 Z" />
        </clipPath>
        <clipPath id={id('shellClip')}>
          <path d="M32 142 Q28 54 120 36 Q212 54 208 142 Q208 190 182 206 Q120 222 58 206 Q32 190 32 142 Z" />
        </clipPath>
      </defs>

      {/* ── Le corps : veste de pilote bleue (ne bouge pas, respire) ── */}
      {!headOnly && (
        <g className="captain-breath">
          <path d="M22 276 Q24 226 70 212 L100 204 L140 204 L170 212 Q216 226 218 276 Z" fill={url('jacket')} />
          <path d="M58 218 Q50 246 52 276 M182 218 Q190 246 188 276" stroke="var(--color-brand-blue-strong)" strokeWidth="2" fill="none" />
          {/* Fermeture éclair */}
          <path d="M120 226 L120 276" stroke={NAVY} strokeWidth="3" />
          <path d="M120 228 L120 276" stroke={mix(BLUE, 20)} strokeWidth="1.2" strokeDasharray="2 2.5" />
          <rect x="116" y="236" width="8" height="12" rx="2" fill={url('metal')} />
          {/* Col bleu nuit rabattu */}
          <path d="M84 206 L120 230 L104 244 L72 216 Z M156 206 L120 230 L136 244 L168 216 Z" fill={NAVY} />
          {/* Écusson aux ailes, avec une petite lumière */}
          <g transform="translate(150 240)">
            <rect x="-2" y="-2" width="34" height="22" rx="6" fill={NAVY} />
            <path d="M15 9 L3 5 Q8 9 3 13 Z M15 9 L27 5 Q22 9 27 13 Z" fill={WHITE} />
            <circle className="captain-led" cx="15" cy="9" r="2.6" fill={CYAN} />
          </g>
          <rect x="74" y="240" width="22" height="14" rx="3" fill="none" stroke="var(--color-brand-blue-strong)" strokeWidth="2" />
          <path d="M28 252 Q40 232 62 222 M212 252 Q200 232 178 222" stroke={mix(CYAN, 35)} strokeWidth="4" strokeLinecap="round" fill="none" />
          <rect x="102" y="196" width="36" height="16" rx="6" fill={NAVY} />
        </g>
      )}

      {/* ── La tête : casque, visière, masque (elle bouge un peu) ── */}
      <g className="captain-head">
        <path d="M32 142 Q28 54 120 36 Q212 54 208 142 Q208 190 182 206 Q120 222 58 206 Q32 190 32 142 Z" fill={url('shell')} />
        <g clipPath={url('shellClip')}>
          <path d="M120 30 Q124 70 122 100" stroke={BLUE} strokeWidth="14" strokeLinecap="round" fill="none" />
          <path d="M109 34 Q111 66 111 98 M131 34 Q133 66 133 98" stroke={WHITE} strokeWidth="2" strokeLinecap="round" fill="none" opacity=".85" />
        </g>
        <path d="M56 86 Q74 56 110 46" stroke={WHITE} strokeWidth="7" strokeLinecap="round" fill="none" opacity=".22" />

        {/* Protège-oreilles moulés dans la coque, pivot de la visière en métal */}
        <path d="M34 128 Q46 120 60 126 Q66 160 60 194 Q46 200 36 192 Q30 160 34 128 Z" fill={url('pod')} stroke={DARK} strokeWidth="2" />
        <circle cx="48" cy="152" r="9" fill={url('metal')} stroke={NAVY} strokeWidth="2" />
        <circle cx="48" cy="152" r="3.5" fill={BLUE} />
        <path d="M206 128 Q194 120 180 126 Q174 160 180 194 Q194 200 204 192 Q210 160 206 128 Z" fill={url('pod')} stroke={DARK} strokeWidth="2" />
        <circle cx="192" cy="152" r="9" fill={url('metal')} stroke={NAVY} strokeWidth="2" />
        <circle cx="192" cy="152" r="3.5" fill={BLUE} />

        {/* Visière fumée, avec les yeux dedans */}
        <path d="M54 98 Q120 72 186 98 Q194 128 180 150 Q120 166 60 150 Q46 128 54 98 Z" fill={url('visor')} stroke={DARK} strokeWidth="3" />
        <g clipPath={url('visorClip')}>
          <g className="captain-eyes">
            <ellipse className="captain-glow" cx="95" cy="122" rx="25" ry="21" fill={url('eye')} />
            <ellipse className="captain-glow" cx="145" cy="122" rx="25" ry="21" fill={url('eye')} />
            <rect className="captain-eye" x="85" y="108" width="20" height="28" rx="10" fill={mix(CYAN, 12)} />
            <rect className="captain-eye" x="135" y="108" width="20" height="28" rx="10" fill={mix(CYAN, 12)} />
            <circle cx="96" cy="119" r="4.5" fill={CYAN} />
            <circle cx="146" cy="119" r="4.5" fill={CYAN} />
            <circle cx="98" cy="116" r="1.6" fill={WHITE} />
            <circle cx="148" cy="116" r="1.6" fill={WHITE} />
            {/* Paupières basses : yeux rieurs quand il parle */}
            <path className="captain-lid" d="M82 138 Q95 118 108 138 Z M132 138 Q145 118 158 138 Z" fill={VISOR} />
          </g>
          <path d="M62 104 Q100 86 150 90" stroke={WHITE} strokeWidth="3" fill="none" opacity=".18" strokeLinecap="round" />
          <rect className="captain-sheen" x="60" y="70" width="24" height="110" fill={WHITE} opacity="0" transform="rotate(18 120 120)" />
        </g>
        <path d="M52 98 Q120 68 188 98" stroke={url('metal')} strokeWidth="5" fill="none" strokeLinecap="round" />

        {/* Masque à oxygène, avec la bouche */}
        <path d="M84 160 Q120 150 156 160 Q166 184 148 204 Q120 216 92 204 Q74 184 84 160 Z" fill={url('mask')} stroke={METAL_DARK} strokeWidth="2" />
        <path d="M92 164 Q120 156 148 164" stroke={WHITE} strokeWidth="2.5" fill="none" opacity=".7" strokeLinecap="round" />
        <rect x="98" y="168" width="44" height="26" rx="11" fill={VISOR} />
        <path className="captain-smile" d="M108 178 Q120 189 132 178" stroke={CYAN} strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <g className="captain-mouth-open"><ellipse className="captain-mouth" cx="120" cy="181" rx="13" ry="8" fill={CYAN} /></g>
        <g className="captain-dots" fill={CYAN}>
          <circle className="captain-dot" cx="110" cy="181" r="3" />
          <circle className="captain-dot" cx="120" cy="181" r="3" />
          <circle className="captain-dot" cx="130" cy="181" r="3" />
        </g>

        {/* Micro : bras fixé au protège-oreille droit, capsule contre le masque */}
        <path d="M190 160 Q188 190 158 192" stroke={DARK} strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M190 160 Q188 190 158 192" stroke={mix(NAVY, 75)} strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <rect x="146" y="185" width="16" height="13" rx="6.5" fill={VISOR} stroke={DARK} strokeWidth="1.5" />
        <path d="M150 189 h8 M150 192 h8 M150 195 h8" stroke={mix(NAVY, 60)} strokeWidth="1.2" />
      </g>
    </svg>
  );
}
