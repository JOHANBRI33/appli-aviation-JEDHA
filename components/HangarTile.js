/**
 * components/HangarTile.js
 *
 * Vignette d'un avion du Hangar (composant « Vignette Hangar » du Figma
 * « Écrans MVP »), utilisée dans la grille de 2 colonnes de app/hangar.
 *
 * Tous les avions du Hangar ont été photographiés (la « Collection » sans
 * photo a été retirée avec la migration 016) : fond bleu, badge et étiquette
 * de rareté. La zone photo montre la photo de l'utilisateur (adresse signée
 * temporaire), sinon l'avion dessiné, comme dans le Figma.
 *
 * Props :
 *   aircraft  {object}       ligne de la table aircraft (id, name, manufacturer, rarity)
 *   photoUrl  {string|null}  adresse signée de la photo de l'utilisateur (facultatif)
 *   href      {string}       lien vers la carte de l'avion
 */

import Link from 'next/link';
import RarityTag from '@/components/RarityTag';
import RarityBadge from '@/components/RarityBadge';
import { PlaneIcon } from '@/components/icons';

export default function HangarTile({ aircraft, photoUrl = null, href }) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-2 overflow-hidden rounded-lg border border-line bg-surface-raised pb-3"
    >
      {/* Zone photo, avec le badge de rareté dans le coin */}
      <div className="relative flex h-26 items-center justify-center overflow-hidden bg-linear-to-b from-brand-blue to-brand-blue-soft text-on-brand">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- adresse signée Supabase, temporaire : next/image ne doit pas la mettre en cache
          <img src={photoUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <PlaneIcon className="h-11.5 w-11.5" strokeWidth={1.5} />
        )}
        <RarityBadge
          rarity={aircraft.rarity}
          width={68}
          decorative
          className="absolute top-0.5 right-0.5"
        />
      </div>

      {/* Nom, constructeur, rareté */}
      <div className="flex min-w-0 flex-col items-start gap-1.5 px-3">
        <div className="flex w-full min-w-0 flex-col">
          <span className="typo-item-title truncate text-ink">{aircraft.name}</span>
          <span className="truncate text-xs text-ink-muted">{aircraft.manufacturer}</span>
        </div>
        <RarityTag rarity={aircraft.rarity} />
      </div>
    </Link>
  );
}
