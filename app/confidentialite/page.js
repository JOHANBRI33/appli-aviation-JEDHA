/**
 * app/confidentialite/page.js
 *
 * Politique de confidentialité (RGPD) : quelles données, pourquoi, combien de
 * temps, chez qui, et comment exercer ses droits. Le texte suit ce que fait
 * réellement l'appli (voir CLAUDE.md, « Données personnelles ») : à mettre à
 * jour à chaque nouvelle donnée collectée.
 */

import Link from 'next/link';
import { LegalPage, LegalSection } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Confidentialité — Flight Hunter' };

export default function ConfidentialitePage() {
  const mail = <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>;

  return (
    <LegalPage title="Confidentialité">
      <LegalSection title="En bref">
        <ul>
          <li>Nous ne collectons que ce qui sert à faire marcher l&apos;appli.</li>
          <li>Rien n&apos;est vendu, il n&apos;y a ni publicité ni mesure d&apos;audience.</li>
          <li>Ta position n&apos;est jamais enregistrée.</li>
          <li>Tu peux supprimer ton compte et toutes tes photos à tout moment, toi-même.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Qui est responsable de tes données ?">
        <p>
          {LEGAL.owner}, éditrice de {LEGAL.siteName}. Pour toute question : {mail}.
        </p>
      </LegalSection>

      <LegalSection title="Ce que nous enregistrons">
        <p><strong>Ton compte</strong> (si tu en crées un) :</p>
        <ul>
          <li>ton email et ton pseudo ; si tu te connectes avec Google, Google transmet aussi ton nom et ta photo de profil, conservés avec ton compte d&apos;authentification chez Supabase. L&apos;appli continue d&apos;utiliser le pseudo et l&apos;avatar que tu as choisis ;</li>
          <li>si tu as choisi un mot de passe, il est gardé sous forme chiffrée : personne de l&apos;équipe ne peut le lire ;</li>
          <li>l&apos;avatar que tu choisis, et ta photo de profil si tu en ajoutes une (visible par toi seul).</li>
        </ul>
        <p><strong>Ton Hangar</strong> :</p>
        <ul>
          <li>les avions que tu ajoutes, avec leur date ;</li>
          <li>les photos que tu choisis de garder (5 au plus par avion), réduites et rangées dans un espace privé
            que toi seul peux voir ;</li>
          <li>le lieu, seulement si tu l&apos;écris toi-même ;</li>
          <li>ce que l&apos;IA avait proposé pour la photo, qui sert à calculer tes points.</li>
        </ul>
        <p>
          <strong>Ce que voient les autres</strong> : dans le classement, les autres comptes voient ton pseudo,
          ton avatar, ton nombre d&apos;avions vus et ton score. Jamais ton email, tes photos ni ta photo de profil.
        </p>
        <p>
          <strong>La limite d&apos;analyses</strong> : pour éviter les abus, chaque analyse de photo est comptée
          avec une empreinte chiffrée de ton adresse IP (ou de ton compte) et l&apos;heure. Ton adresse IP
          n&apos;est jamais gardée en clair, et l&apos;empreinte est effacée au bout de 24 heures. Il ne reste
          alors que l&apos;heure de l&apos;analyse, sans rien qui permette de savoir qui l&apos;a faite : elle sert
          à compter les analyses de l&apos;appli et elle est effacée au bout de 13 mois.
        </p>
      </LegalSection>

      <LegalSection title="Les photos que tu analyses">
        <p>
          Pour reconnaître l&apos;avion, la photo est envoyée à Gemini, le service d&apos;intelligence artificielle de
          Google, depuis notre serveur. Nous utilisons la version payante de ce service : Google ne se sert pas
          des photos pour améliorer ses produits. Nous ne gardons pas la photo, sauf si tu ajoutes l&apos;avion à
          ton Hangar.
          Si une immatriculation est lisible, elle est affichée mais jamais enregistrée.
        </p>
        <p>Évite de photographier des personnes reconnaissables.</p>
      </LegalSection>

      <LegalSection title="Le Copilote">
        <p>
          Sur la fiche d&apos;un avion, si tu es connecté, tu peux poser des questions au Copilote. Ta question,
          le nom de l&apos;avion affiché et l&apos;identifiant de ton compte partent de notre serveur vers n8n, l&apos;outil
          qui fait tourner le Copilote. Pour te répondre, il lit ton Hangar (tes avions, tes points, le nombre de
          photos), en lecture seule, sans jamais voir tes photos, ton email ni ton mot de passe.
        </p>
        <p>
          La réponse est écrite par Claude, l&apos;intelligence artificielle d&apos;Anthropic, qui reçoit ta question et
          ce que le Copilote a lu dans ton Hangar. N&apos;écris pas d&apos;informations personnelles dans tes questions.
        </p>
      </LegalSection>

      <LegalSection title="Ta position">
        <p>
          L&apos;appli te demande ta position seulement dans deux cas, et tu peux toujours refuser :
        </p>
        <ul>
          <li>à l&apos;envoi d&apos;une photo prise à l&apos;instant, pour reconnaître les avions qui passent au-dessus
            de toi ;</li>
          <li>à l&apos;ouverture de « Le ciel autour de moi », pour centrer la carte.</li>
        </ul>
        <p>
          Elle est arrondie (à environ 1 km pour la photo), utilisée sur le moment et jamais enregistrée. Notre
          serveur l&apos;arrondit encore à environ 5 km avant de demander à adsb.lol les avions en vol.
        </p>
      </LegalSection>

      <LegalSection title="Dans ton téléphone">
        <p>
          L&apos;appli utilise uniquement des cookies nécessaires à son fonctionnement : ceux qui te gardent
          connecté, des cookies temporaires qui sécurisent la connexion et te ramènent à la bonne page après
          l&apos;inscription, la connexion Google ou un changement de mot de passe, et un cookie qui retient que
          tu as déjà vu la présentation de l&apos;appli (pendant un an). Ils ne demandent pas ton accord, car
          l&apos;appli ne marche pas sans eux.
        </p>
        <p>Ton navigateur garde aussi :</p>
        <ul>
          <li>ton email de connexion, pour le pré-remplir (jamais ton mot de passe) ;</li>
          <li>le dernier lieu que tu as écrit ;</li>
          <li>pendant que tu crées ton compte, le résultat de ta dernière analyse et ses photos : 24 heures au plus,
            effacés dès qu&apos;ils sont relus.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Combien de temps ?">
        <ul>
          <li>Compte, Hangar et photos : tant que ton compte existe.</li>
          <li>Empreinte de la limite d&apos;analyses : 24 heures.</li>
          <li>Heure d&apos;une analyse, sans empreinte : 13 mois.</li>
          <li>Position : jamais enregistrée.</li>
          <li>Questions au Copilote : jamais enregistrées dans notre base ; n8n garde les derniers messages de
            la conversation le temps de la discussion.</li>
        </ul>
        <p>
          « Supprimer mon compte » efface immédiatement ton compte, ton profil, ton Hangar, tes photos et ta photo
          de profil.
        </p>
      </LegalSection>

      <LegalSection title="Nos prestataires">
        <ul>
          <li>Vercel (hébergement du site, États-Unis) ;</li>
          <li>Supabase (comptes, connexion et Hangar, photos) ;</li>
          <li>Google (connexion au compte et analyse des photos par Gemini) ;</li>
          <li>adsb.lol (avions en vol, reçoit seulement une position arrondie à 5 km) ;</li>
          <li>n8n (fonctionnement du Copilote, Union européenne) ;</li>
          <li>Anthropic (réponses du Copilote par Claude, États-Unis) ;</li>
          <li>Hostinger (boîte mail {LEGAL.contactEmail} : reçoit les messages que tu nous écris, Union européenne).</li>
        </ul>
        <p>
          Certains sont installés hors de l&apos;Union européenne. Les transferts se font dans le cadre prévu
          par le RGPD (clauses contractuelles types de la Commission européenne ou cadre de protection des
          données UE–États-Unis).
        </p>
      </LegalSection>

      <LegalSection title="Pourquoi nous avons le droit de les utiliser">
        <p>
          Tes données servent à te rendre le service que tu demandes en utilisant l&apos;appli (article 6.1.b du
          RGPD). La limite d&apos;analyses repose sur notre intérêt légitime à protéger l&apos;appli des abus
          (article 6.1.f). Ta position n&apos;est utilisée qu&apos;avec ton accord, donné sur le moment.
        </p>
      </LegalSection>

      <LegalSection title="Tes droits">
        <p>
          Tu peux demander à voir, corriger, effacer ou récupérer tes données, ou t&apos;opposer à leur
          utilisation, en écrivant à {mail}. Nous répondons dans un délai d&apos;un mois.
        </p>
        <p>
          Tu peux aussi supprimer ton compte toi-même dans <Link href="/compte">Mon compte</Link>.
        </p>
        <p>
          Si tu estimes que tes droits ne sont pas respectés, tu peux faire une réclamation auprès de la CNIL
          (<a href="https://www.cnil.fr" target="_blank" rel="noreferrer">cnil.fr</a>).
        </p>
      </LegalSection>
    </LegalPage>
  );
}
