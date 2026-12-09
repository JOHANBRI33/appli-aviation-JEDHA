/**
 * app/cgu/page.js
 *
 * Conditions générales d'utilisation. Flight Hunter est gratuit et ne vend
 * rien : ce sont des CGU (règles d'utilisation), pas des CGV (conditions de
 * vente, obligatoires seulement quand on vend quelque chose).
 */

import Link from 'next/link';
import { LegalPage, LegalSection } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Conditions d’utilisation — Flight Hunter' };

// Âge minimum pour utiliser l'appli (décision d'équipe du 09/12/2026) : les
// conditions de l'API Gemini (Google) interdisent les applis destinées aux
// moins de 18 ans.
const MIN_AGE = 18;

export default function CguPage() {
  return (
    <LegalPage title="Conditions d’utilisation">
      <LegalSection title="L’appli">
        <p>
          {LEGAL.siteName} permet de photographier un avion, de le faire reconnaître par une intelligence
          artificielle, de découvrir sa fiche et de le collectionner dans son Hangar. C&apos;est un projet de
          formation, gratuit et sans publicité. En utilisant l&apos;appli, tu acceptes ces conditions.
        </p>
      </LegalSection>

      <LegalSection title="Qui peut l’utiliser">
        <p>
          L&apos;appli est réservée aux personnes de {MIN_AGE} ans et plus. On peut identifier des avions sans
          compte, avec un nombre d&apos;analyses limité. Le compte, gratuit, permet de garder ses avions dans le
          Hangar, d&apos;obtenir des points et d&apos;apparaître dans le classement.
        </p>
      </LegalSection>

      <LegalSection title="Ton compte">
        <ul>
          <li>Un seul compte par personne, avec un email qui t&apos;appartient.</li>
          <li>Ton mot de passe est personnel : ne le partage pas.</li>
          <li>Ton pseudo est visible des autres joueurs : il doit rester respectueux.</li>
          <li>Tu peux supprimer ton compte à tout moment dans <Link href="/compte">Mon compte</Link>.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Photographier en respectant les règles">
        <ul>
          <li>Respecte les zones où la photo est interdite, notamment certains terrains militaires.</li>
          <li>Ne gêne jamais les pistes, les avions ou le personnel des aérodromes, et suis leurs consignes.</li>
          <li>Évite de photographier des personnes reconnaissables sans leur accord.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Le jeu">
        <p>
          Les points, les badges et le classement n&apos;ont aucune valeur en argent. Un avion rapporte des
          points quand il est vu en vrai et reconnu par l&apos;IA. L&apos;équipe peut retirer les points obtenus en
          trichant (photos copiées sur internet, avion choisi au hasard) ou suspendre un compte qui triche.
        </p>
      </LegalSection>

      <LegalSection title="Les limites de l’appli">
        <ul>
          <li>
            La reconnaissance par IA peut se tromper : l&apos;appli indique quand elle n&apos;est pas sûre, et tu
            peux corriger.
          </li>
          <li>
            Les fiches viennent de sources libres (Wikidata, Wikipédia) et peuvent contenir des erreurs.
          </li>
          <li>
            Les avions en vol (adsb.lol) sont donnés à titre indicatif : ne t&apos;en sers jamais pour la
            navigation ou la sécurité.
          </li>
          <li>
            L&apos;appli peut être interrompue, modifiée ou arrêtée à tout moment, sans garantie de
            disponibilité.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Tes photos">
        <p>
          Tes photos restent à toi. En les gardant dans ton Hangar, tu nous autorises seulement à les stocker et
          à te les afficher. Elles ne sont ni publiées ni montrées aux autres joueurs.
        </p>
      </LegalSection>

      <LegalSection title="Tes données">
        <p>
          Tout est expliqué dans la page <Link href="/confidentialite">Confidentialité</Link>.
        </p>
      </LegalSection>

      <LegalSection title="Changements et droit applicable">
        <p>
          Ces conditions peuvent évoluer : la date de mise à jour est indiquée en haut de la page. Elles sont
          soumises au droit français. Pour toute question :{' '}
          <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
