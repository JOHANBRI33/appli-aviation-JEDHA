'use client';

/**
 * app/calendrier/SortiesTabs.js — onglets « Meetings » et « Musées » du Calendrier
 *
 * Même sélecteur que le Hangar (fond blanc, contour bleu, onglet actif en
 * bleu). L'onglet choisi est dans l'adresse (?onglet=musees) : on peut
 * partager le lien, et le retour arrière retrouve le bon onglet.
 *
 * Props :
 *   meetings  {ReactNode}  contenu de l'onglet Meetings (CalendrierClient)
 *   museums   {ReactNode}  contenu de l'onglet Musées (MuseesClient)
 */

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

const TABS = [
  { id: 'meetings', label: 'Meetings' },
  { id: 'musees', label: 'Musées' },
];

export default function SortiesTabs({ meetings, museums }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = searchParams.get('onglet') === 'musees' ? 'musees' : 'meetings';

  function choose(id) {
    // replace : changer d'onglet n'ajoute pas une page à l'historique
    router.replace(id === 'musees' ? `${pathname}?onglet=musees` : pathname, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Sorties aviation" className="flex gap-1 rounded-md border-2 border-brand-blue/45 bg-surface-raised p-1">
        {TABS.map(({ id, label }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`onglet-${id}`}
              aria-selected={active}
              aria-controls="sorties-contenu"
              onClick={() => choose(id)}
              className={`min-h-11 flex-1 rounded-[11px] text-sm
                          ${active ? 'gloss bg-brand-blue font-semibold text-on-brand shadow-tab' : 'font-medium text-brand-navy'}`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div id="sorties-contenu" role="tabpanel" aria-labelledby={`onglet-${tab}`}>
        {tab === 'musees' ? museums : meetings}
      </div>
    </div>
  );
}
