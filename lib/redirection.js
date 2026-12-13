/**
 * lib/redirection.js
 *
 * Gestion du paramètre « suivant » : la page où revenir après la connexion
 * (ex. /connexion?suivant=/hangar/carte/rafale).
 *
 * Utilisé par le proxy, les pages et les Server Actions : pas de 'server-only'.
 */

/**
 * Renvoie le chemin s'il est sûr, sinon `fallback`.
 * Sûr = chemin interne à l'appli : commence par un seul « / ».
 * Refusé : « https://site-pirate.fr », « //site-pirate.fr », « /\site-pirate.fr »
 * (sinon un lien piégé pourrait renvoyer l'utilisateur ailleurs après sa connexion).
 *
 * @param {unknown} path
 * @param {string} [fallback]
 * @returns {string}
 */
export function safeNextPath(path, fallback = '/hangar') {
  if (typeof path !== 'string') return fallback
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return fallback
  return path
}

/**
 * Adresse de la page de connexion qui ramène ensuite à `nextPath`.
 * @param {string} nextPath
 */
export function loginUrl(nextPath) {
  return `/connexion?suivant=${encodeURIComponent(safeNextPath(nextPath))}`
}

/**
 * Cookie posé quand on demande un lien « mot de passe oublié »
 * (requestPasswordReset, app/auth/actions.js). Au retour du lien
 * (app/auth/confirm), il indique d'ouvrir « Nouveau mot de passe » plutôt que
 * l'accueil : le lien par défaut de Supabase (?code=…) ne dit pas s'il s'agit
 * d'une inscription ou d'une réinitialisation.
 */
export const RESET_COOKIE = 'reinit-mot-de-passe'

/**
 * Cookie de la page de retour après l'inscription, posé par signUp quand
 * l'email doit être confirmé : le lien du mail ne porte pas le paramètre
 * « suivant » (les Redirect URLs de Supabase restent des adresses exactes).
 * app/auth/confirm le relit puis l'efface. Ne contient qu'un chemin interne,
 * vérifié par safeNextPath à l'écriture ET à la lecture.
 * Ex. /photo?reprise=1 : le visiteur retrouve l'avion qu'il voulait garder.
 */
export const NEXT_COOKIE = 'page-apres-inscription'

/** Marque le retour d'une tentative de connexion OAuth Google pour afficher les erreurs au bon endroit. */
export const GOOGLE_OAUTH_COOKIE = 'connexion-google-en-cours'
