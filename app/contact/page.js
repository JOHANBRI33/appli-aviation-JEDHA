/**
 * app/contact/page.js
 *
 * Contact : un bouton qui ouvre la messagerie du téléphone vers l'adresse de
 * l'équipe (lien mailto, sans formulaire ni service d'envoi d'emails).
 */

import Link from 'next/link';
import { LegalPage, LegalSection } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata = { title: 'Contact — Flight Hunter' };

const SUBJECT = encodeURIComponent('Flight Hunter');

export default function ContactPage() {
  return (
    <LegalPage title="Contact">
      <LegalSection title="Écrire à l'équipe">
        <p>
          Une question, un avion mal reconnu, une idée, un meeting à ajouter au Calendrier ? Écris-nous,
          nous répondons dès que possible.
        </p>
      </LegalSection>

      <a
        href={`mailto:${LEGAL.contactEmail}?subject=${SUBJECT}`}
        className="typo-label flex h-13.5 w-full items-center justify-center rounded-md bg-brand-blue px-5
                   text-on-brand active:bg-brand-blue-strong btn-3d btn-shine"
      >
        Écrire à l&apos;équipe
      </a>
      <p className="typo-body-sm -mt-3 text-center text-ink-muted">{LEGAL.contactEmail}</p>

      <LegalSection title="Tes données personnelles">
        <p>
          Pour voir, corriger ou effacer tes données, écris à la même adresse. Tu peux aussi supprimer ton
          compte toi-même, tout de suite, dans <Link href="/compte">Mon compte</Link> → « Supprimer mon
          compte ». Plus de détails dans la page <Link href="/confidentialite">Confidentialité</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
