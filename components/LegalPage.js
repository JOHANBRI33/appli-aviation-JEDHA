/**
 * components/LegalPage.js
 *
 * Mise en page commune des pages légales : bouton retour, titre, date de mise
 * à jour, puis le texte. Fond uni (pas de ciel animé) pour une lecture facile,
 * et le bas de page légal pour passer d'une page à l'autre.
 *
 * Exports :
 *   LegalPage     {title, children}  la page
 *   LegalSection  {title, children}  un bloc avec son titre
 *
 * Utilisation :
 *   <LegalPage title="Mentions légales">
 *     <LegalSection title="Éditeur"><p>…</p></LegalSection>
 *   </LegalPage>
 */

import BackButton from '@/components/BackButton';
import LegalFooter from '@/components/LegalFooter';
import { LEGAL } from '@/lib/legal';

export function LegalPage({ title, children }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col bg-surface px-6 pt-3 pb-8 lg:max-w-2xl lg:pt-8">
      <BackButton />

      <header className="flex flex-col gap-1 pb-5">
        <h1 className="typo-title-lg text-ink">{title}</h1>
        <p className="typo-data text-ink-muted">Mise à jour le {LEGAL.updatedOn}</p>
      </header>

      <div className="flex flex-col gap-6">{children}</div>

      <LegalFooter className="mt-auto pt-10" />
    </main>
  );
}

export function LegalSection({ title, children }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="typo-title-md text-ink">{title}</h2>
      {/* Paragraphes et listes du bloc, avec le style de texte de la charte */}
      <div className="typo-body flex flex-col gap-2 text-ink [&_a]:font-semibold [&_a]:text-brand-blue [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
