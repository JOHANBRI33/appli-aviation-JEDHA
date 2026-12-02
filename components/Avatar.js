/**
 * components/Avatar.js
 *
 * Le rond qui représente un utilisateur, partout dans l'appli. Dans cet ordre :
 *   1. sa photo de profil (photoUrl) : recadrée au centre (object-cover),
 *      sans marge. Seul son propriétaire la voit : on ne la passe JAMAIS
 *      pour afficher quelqu'un d'autre (classement…) ;
 *   2. sinon son avatar (lib/avatars.js) : image entière (object-contain)
 *      avec 10 % de marge, pour que les ailes qui dépassent du disque dessiné
 *      ne soient pas coupées ;
 *   3. sinon l'initiale de son pseudo sur fond bleu nuit.
 * Photo et avatar sont toujours dans un cercle blanc (bg-surface-raised)
 * bordé de border-line : certains avatars ont un fond blanc, d'autres un
 * fond transparent, le cercle blanc les rend tous pareils.
 *
 * Props :
 *   photoUrl {string|null}  adresse signée de la photo (propriétaire seulement)
 *   avatar   {number|null}  numéro choisi (profiles.avatar)
 *   username {string}       pour l'initiale de secours
 *   size     {number}       diamètre en px (40 dans le classement, 96 dans Mon compte)
 */

import Image from 'next/image';
import { getAvatar } from '@/lib/avatars';

const CIRCLE = 'block shrink-0 overflow-hidden rounded-full border border-line bg-surface-raised';

export default function Avatar({ photoUrl = null, avatar, username = '', size = 40, className = '' }) {
  const box = { width: size, height: size };

  if (photoUrl) {
    return (
      <span style={box} className={`${CIRCLE} ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- adresse signée Supabase, temporaire : next/image ne doit pas la mettre en cache */}
        <img src={photoUrl} alt="Ma photo de profil" className="h-full w-full object-cover object-center" />
      </span>
    );
  }

  const chosen = getAvatar(avatar);
  if (!chosen) {
    return (
      <span
        aria-hidden="true"
        style={{ ...box, fontSize: Math.round(size * 0.45) }}
        className={`flex shrink-0 items-center justify-center rounded-full bg-brand-navy font-display font-bold
                    leading-none text-on-brand uppercase ${className}`}
      >
        {username.charAt(0)}
      </span>
    );
  }

  return (
    <span
      // Marge de 10 % du diamètre, en px. (Un padding en % se calculerait sur
      // la largeur du PARENT, pas du cercle : dans une ligne du classement,
      // l'image disparaissait.)
      style={{ ...box, padding: Math.max(2, Math.round(size * 0.1)) }}
      className={`${CIRCLE} ${className}`}
    >
      <span className="relative block h-full w-full">
        <Image src={chosen.src} alt={chosen.alt} fill sizes={`${size}px`} className="object-contain" />
      </span>
    </span>
  );
}
