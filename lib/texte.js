/**
 * lib/texte.js — comparer des textes saisis par l'utilisateur
 *
 * Partagé par la recherche (app/recherche) et la correction du résultat
 * d'une photo (app/photo). Navigateur et serveur.
 */

/**
 * Met un texte sous une forme comparable : minuscules et sans accents.
 * « Hélicoptère » → « helicoptere ». normalize('NFD') sépare chaque lettre
 * de son accent, puis on supprime les accents (caractères U+0300 à U+036F).
 */
export function normalizeText(text) {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
