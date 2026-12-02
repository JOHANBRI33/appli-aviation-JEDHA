/**
 * lib/avatars.js — les 10 avatars (public/avatars/, 768 × 768 px)
 *
 * La base n'enregistre que le numéro choisi (profiles.avatar, migration 009).
 * Utilisable côté serveur et navigateur.
 */

export const AVATARS = [
  { id: 1,  alt: 'Avatar : avion de ligne blanc et bleu' },
  { id: 2,  alt: 'Avatar : avion de chasse gris-bleu' },
  { id: 3,  alt: 'Avatar : hélicoptère jaune' },
  { id: 4,  alt: 'Avatar : chasseur d’époque vert olive' },
  { id: 5,  alt: 'Avatar : avion cargo militaire kaki' },
  { id: 6,  alt: 'Avatar : biplan bleu et orange' },
  { id: 7,  alt: 'Avatar : hydravion jaune et blanc' },
  { id: 8,  alt: 'Avatar : avion à hélice rose et blanc' },
  { id: 9,  alt: 'Avatar : avion léger turquoise et blanc' },
  { id: 10, alt: 'Avatar : planeur vert anis' },
].map(avatar => ({ ...avatar, src: `/avatars/avatar-${String(avatar.id).padStart(2, '0')}.webp` }));

/** L'avatar de ce numéro, ou null (aucun choisi, ou numéro inconnu). */
export function getAvatar(id) {
  return AVATARS.find(avatar => avatar.id === Number(id)) ?? null;
}
