/**
 * lib/legal.js
 *
 * Informations des pages légales (mentions légales, confidentialité, CGU,
 * contact), réunies ici pour être changées à un seul endroit.
 *
 * CONTACT_EMAIL : adresse publique de contact et des demandes RGPD.
 * À VÉRIFIER par l'équipe : elle doit exister et être relevée (boîte ou
 * redirection créée sur le nom de domaine flighthunter.net).
 */

export const LEGAL = {
  siteName: 'Flight Hunter',
  siteUrl: 'https://www.flighthunter.net',
  // Porteuse du projet, titulaire du nom de domaine : éditrice et directrice de la publication
  owner: 'Alexandra Robins',
  designer: 'Frédéric Boujon',
  developer: 'Johan Bridet',
  contactEmail: 'contact@flighthunter.net',
  // Date de dernière mise à jour affichée en haut des pages légales
  updatedOn: '9 décembre 2026',
};

/** Liens du bas de page, dans l'ordre d'affichage. */
export const LEGAL_LINKS = [
  { href: '/mentions-legales', label: 'Mentions légales' },
  { href: '/confidentialite', label: 'Confidentialité' },
  { href: '/cgu', label: 'CGU' },
  { href: '/contact', label: 'Contact' },
];
