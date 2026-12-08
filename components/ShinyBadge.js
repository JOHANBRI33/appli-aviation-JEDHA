/**
 * components/ShinyBadge.js
 *
 * Badge ailé de rareté (RarityBadge) avec deux effets, pour les moments de
 * récompense (avion ajouté au Hangar, badges obtenus dans le Hangar) :
 *   - pop   : le badge arrive en grossissant avec un petit rebond ;
 *   - shine : un reflet blanc traverse le badge (le reflet est découpé à la
 *             forme du dessin grâce à mask-image, il ne déborde pas).
 *
 * Rien ne bouge si l'utilisateur a demandé moins d'animations (motion-safe:).
 * Sans hooks : utilisable dans un Server Component (page du Hangar).
 *
 * Props : celles de RarityBadge (rarity, width, muted, decorative), plus
 *   pop    {boolean}  arrivée avec rebond (false par défaut)
 *   shine  {boolean}  reflet (false par défaut)
 *   delay  {number}   décalage des deux effets, en ms (0 par défaut)
 */

import RarityBadge from '@/components/RarityBadge';
import { RARITY_LEVELS } from '@/lib/points';

export default function ShinyBadge({ rarity, width, muted = false, decorative = false, pop = false, shine = false, delay = 0 }) {
  const level = RARITY_LEVELS[rarity];
  if (!level) return null;

  return (
    <span
      className={`relative inline-flex ${pop ? 'motion-safe:animate-badge-pop' : ''}`}
      style={pop ? { animationDelay: `${delay}ms` } : undefined}
    >
      <RarityBadge rarity={rarity} width={width} muted={muted} decorative={decorative} />
      {shine && (
        <span
          aria-hidden="true"
          className="badge-shine pointer-events-none absolute inset-0 opacity-0 motion-safe:animate-shine"
          style={{
            // Le reflet ne se voit que sur le dessin du badge
            maskImage: `url(/badges/${level.slug}.svg)`,
            WebkitMaskImage: `url(/badges/${level.slug}.svg)`,
            animationDelay: `${delay + (pop ? 450 : 0)}ms`,
          }}
        />
      )}
    </span>
  );
}
