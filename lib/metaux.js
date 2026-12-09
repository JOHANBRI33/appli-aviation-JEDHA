/**
 * lib/metaux.js
 *
 * Dégradés « métal » (bronze, argent, or, platine, violet) partagés par la
 * carte à collectionner (components/CollectibleCard.js) et le podium du
 * classement (app/classement/page.js). Valeurs reprises du Figma « Écrans MVP ».
 * Navigateur et serveur.
 */

const metal = stops => `linear-gradient(135deg, ${stops})`;

export const BRONZE  = metal('#dcb48e 0%, #9c6237 30%, #673a1a 55%, #9c6237 78%, #2b1608 100%');
export const ARGENT  = metal('#ffffff 0%, #c9d3df 30%, #6b7a8f 55%, #c9d3df 78%, #2b3442 100%');
export const OR      = metal('#fff7a8 0%, #ffd000 30%, #d99a00 55%, #ffd000 78%, #5c3d00 100%');
export const PLATINE = metal('#e6f7ff 0%, #7fd3ff 30%, #2a9de0 55%, #7fd3ff 78%, #0b3a66 100%');
export const VIOLET  = metal('#f4ebff 0%, #b48cff 30%, #7a3fd6 55%, #b48cff 78%, #2a0d57 100%');

// Podium du classement : l'or et le bronze, côte à côte, se ressemblaient trop.
// L'or y est plus jaune et le bronze plus cuivré (plus rouge, plus sombre),
// avec un fond de carte de la même teinte.
export const OR_VIF = metal('#fffbd1 0%, #ffe14d 30%, #f2b705 55%, #ffe14d 78%, #7a5600 100%');
export const CUIVRE = metal('#f3b08a 0%, #b8562b 30%, #7a2e12 55%, #b8562b 78%, #3a1205 100%');
export const PODIUM_TINTS = {
  or: '#fff4c2',
  argent: '#eceef2',
  cuivre: '#f3d3c3',
};
