/**
 * lib/intro.js
 *
 * Présentation de l'appli (« Comment ça marche », components/WelcomeIntro.js),
 * montrée à la première visite de l'accueil.
 *
 * INTRO_COOKIE : posé quand on touche « Commencer » ou « Passer » (Server
 * Action finishIntro, app/bienvenue/actions.js). L'accueil le lit côté
 * serveur : sans lui, il affiche la présentation, avec lui, l'accueil
 * normal. Un cookie (et non localStorage) évite que l'accueil s'affiche une
 * fraction de seconde avant la présentation. Il ne contient que « 1 ».
 */

export const INTRO_COOKIE = 'fh-intro-vue';

// Un an : on ne remontre pas la présentation à chaque visite
export const INTRO_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// Slogan de l'appli, en titre de la présentation. Jamais de nom de marque
// qui n'est pas à nous (décision du 15/12/2026).
export const SLOGAN = 'Photographie. Identifie. Collectionne.';
