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
