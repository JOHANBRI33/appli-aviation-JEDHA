/**
 * app/mentions-legales/page.js
 *
 * Mentions légales (obligatoires en France : loi pour la confiance dans
 * l'économie numérique, article 6) : éditeur, directeur de la publication,
 * hébergeur, crédits des contenus repris d'autres sources.
 */

import Link from 'next/link';
import { LegalPage, LegalSection } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Mentions légales — Flight Hunter' };

export default function MentionsLegalesPage() {
  return (
    <LegalPage title="Mentions légales">
      <LegalSection title="Éditeur du site">
        <p>
          {LEGAL.siteName} ({LEGAL.siteUrl}) est un projet de formation réalisé dans le cadre du bootcamp
          Jedha. Il est édité à titre non commercial par {LEGAL.owner}, à l&apos;origine de l&apos;idée et
          titulaire du nom de domaine.
        </p>
        <ul>
          <li>Directrice de la publication : {LEGAL.owner}</li>
          <li>Conception visuelle : {LEGAL.designer}</li>
          <li>Développement : {LEGAL.developer}</li>
          <li>Contact : <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a></li>
        </ul>
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>
          Le site est hébergé par Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis
          (<a href="https://vercel.com" target="_blank" rel="noreferrer">vercel.com</a>).
        </p>
        <p>
          Les comptes, le Hangar et les photos des utilisateurs sont stockés chez Supabase Inc.
          (<a href="https://supabase.com" target="_blank" rel="noreferrer">supabase.com</a>).
        </p>
      </LegalSection>

      <LegalSection title="Contenus et crédits">
        <p>
          Le nom {LEGAL.siteName}, le logo, les dessins, les badges et les textes de l&apos;appli
          appartiennent à leurs auteurs. Merci de ne pas les reprendre sans leur accord.
        </p>
        <p>Certains contenus viennent de sources libres, toujours créditées :</p>
        <ul>
          <li>photos des fiches avion : Wikimedia Commons (auteur et licence indiqués sous chaque photo) ;</li>
          <li>résumés des avions : Wikipédia, licence CC BY-SA 4.0 (lien vers l&apos;article sur chaque fiche) ;</li>
          <li>données techniques des avions : Wikidata (CC0) ;</li>
          <li>fonds de carte : © les contributeurs d&apos;OpenStreetMap (ODbL) ;</li>
          <li>avions en vol : adsb.lol (ODbL) ;</li>
          <li>une partie des meetings aériens : OpenAgenda, jeu de données public d&apos;Opendatasoft.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Données personnelles">
        <p>
          Ce que nous faisons de tes données est expliqué dans la page{' '}
          <Link href="/confidentialite">Confidentialité</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
