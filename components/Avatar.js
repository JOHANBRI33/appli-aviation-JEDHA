/**
 * components/Avatar.js
 *
 * Avatar d'un utilisateur, toujours dans un cercle blanc (bg-surface-raised)
 * bordé de border-line. Certains avatars ont un fond blanc, d'autres un fond
 * transparent : le cercle blanc les rend tous pareils. L'image est entière
 * (object-contain) avec une marge, pour que les ailes qui dépassent du disque
 * dessiné ne soient pas coupées.
 *
 * Sans avatar choisi (ou avant la migration 009) : l'initiale du pseudo sur
 * fond bleu nuit, comme avant.
 *
 * Props :
 *   avatar   {number|null}  numéro choisi (profiles.avatar)
 *   username {string}       pour l'initiale de secours
 *   size     {number}       diamètre en px (40 dans le classement, 96 dans Mon compte)
 */

import Image from 'next/image';
import { getAvatar } from '@/lib/avatars';

export default function Avatar({ avatar, username = '', size = 40, className = '' }) {
  const chosen = getAvatar(avatar);
  const box = { width: size, height: size };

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
      // Marge intérieure de 6 % du diamètre, en px : les ailes restent dans le
      // cercle. (Un padding en % se calculerait sur la largeur du PARENT, pas
      // du cercle : dans une ligne du classement, l'image disparaissait.)
      style={{ ...box, padding: Math.max(2, Math.round(size * 0.06)) }}
      className={`block shrink-0 overflow-hidden rounded-full border border-line bg-surface-raised ${className}`}
    >
      <span className="relative block h-full w-full">
        <Image
          src={chosen.src}
          alt={chosen.alt}
          fill
          sizes={`${size}px`}
          className="object-contain"
        />
      </span>
    </span>
  );
}
