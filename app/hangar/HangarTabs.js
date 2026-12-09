'use client';

/**
 * app/hangar/HangarTabs.js
 *
 * Onglets « Vus en vrai » / « Collection » du Hangar et grille de vignettes
 * (2 colonnes). Seul morceau interactif de l'écran : il garde en mémoire
 * l'onglet choisi, la recherche et le tri (useState).
 *
 * Recherche et tri (s'il y a au moins 2 avions dans l'onglet) :
 *   - champ « Nom ou constructeur » : filtre en direct, sans tenir compte des
 *     majuscules ni des accents (comme l'écran Rechercher) ;
 *   - pastilles de tri :
 *       Récents      ordre d'arrivée dans le Hangar (le plus récent d'abord)
 *       A → Z        par nom
 *       Constructeur regroupés par constructeur (A → Z), puis par nom
 *       Rareté       regroupés du plus rare (Légendaire) au plus courant
 *                    (Bronze), puis par nom
 *   Tout se fait dans le navigateur : rien n'est rechargé.
 *
 * Une vignette « Vus en vrai » ouvre la carte à collectionner de l'avion
 * (/hangar/carte/[id], écran 13), d'où l'on peut aller à la fiche.
 * Une vignette « Collection » (pas de photo, donc pas de carte) ouvre
 * directement la fiche /avions/[id]?depuis=hangar (écran 09).
 *
 * Props :
 *   seen        {object[]}  avions vus en vrai : { aircraft, photoUrl }
 *                           (photoUrl : adresse signée de la photo, ou null)
 *   collection  {object[]}  avions ajoutés depuis une fiche : { aircraft, photoUrl: null }
 *   afterTabs   {ReactNode} affiché juste sous les onglets (barre « Catalogue » de la page)
 */

import { useState } from 'react';
import Link from 'next/link';
import HangarTile from '@/components/HangarTile';
import RarityTag from '@/components/RarityTag';
import { InfoIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { normalizeText } from '@/lib/texte';

// Pastilles de tri, dans l'ordre d'affichage
const SORTS = [
  { id: 'recent',       label: 'Récents' },
  { id: 'name',         label: 'A → Z' },
  { id: 'manufacturer', label: 'Constructeur' },
  { id: 'rarity',       label: 'Rareté' },
];

// Comparaison de textes à la française (« Aérospatiale » avant « Boeing »)
const compareFr = new Intl.Collator('fr', { sensitivity: 'base', numeric: true }).compare;
const byName = (a, b) => compareFr(a.aircraft.name, b.aircraft.name);

const UNKNOWN_MANUFACTURER = 'Constructeur inconnu';

export default function HangarTabs({ seen, collection, afterTabs = null }) {
  const [tab, setTab] = useState('seen');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');

  const tabs = [
    { id: 'seen',       label: `Vus en vrai · ${seen.length}` },
    { id: 'collection', label: `Collection · ${collection.length}` },
  ];
  const items = tab === 'seen' ? seen : collection;

  // 1. Recherche par nom ou constructeur
  const search = normalizeText(query.trim());
  const found = search === ''
    ? items
    : items.filter(({ aircraft }) =>
        normalizeText(aircraft.name).includes(search)
        || normalizeText(aircraft.manufacturer).includes(search));

  // 2. Tri, et groupes avec un titre pour « Constructeur » et « Rareté »
  const groups = groupAndSort(found, sort);

  return (
    <div className="flex flex-col gap-4.5">
      {/* Sélecteur d'onglets : fond blanc et contour bleu, pour se détacher du
          ciel et du décor (le fond gris se fondait dans le reste) */}
      <div
        role="tablist"
        aria-label="Avions du Hangar"
        className="flex gap-1 rounded-md border-2 border-brand-blue/45 bg-surface-raised p-1"
      >
        {tabs.map(({ id, label }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`onglet-${id}`}
              aria-selected={active}
              aria-controls="hangar-grille"
              onClick={() => setTab(id)}
              className={`min-h-11 flex-1 rounded-[11px] text-sm
                          ${active
                            // Onglet actif en bleu (charte : brand-blue = onglet actif), bien visible sur le ciel
                            ? 'gloss bg-brand-blue font-semibold text-on-brand shadow-tab'
                            : 'font-medium text-brand-navy'}`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {afterTabs}

      <div id="hangar-grille" role="tabpanel" aria-labelledby={`onglet-${tab}`} className="flex flex-col gap-4.5">
        {/* Explication de l'onglet Collection (écran 08) */}
        {tab === 'collection' && (
          <p className="flex gap-2.5 rounded-md bg-brand-blue-soft px-3.5 py-3 text-ink">
            <InfoIcon className="mt-0.5 h-4.5 w-4.5 text-brand-blue" />
            <span className="typo-body-sm">
              Les avions que tu n’as pas pu voir en vrai. Ils complètent ta collection mais ne
              rapportent pas de points : pour ça, il faut les prendre en photo.
            </span>
          </p>
        )}

        {/* Recherche et tri : utiles seulement à partir de 2 avions */}
        {items.length >= 2 && (
          <div className="flex flex-col gap-1.5">
            <label
              className="flex h-12 items-center gap-2.5 rounded-md border-[1.5px] border-line
                         bg-surface-raised px-3.5 focus-within:border-ink"
            >
              <SearchIcon className="h-5 w-5 text-ink" />
              <span className="sr-only">Rechercher dans mon Hangar par nom ou constructeur</span>
              <input
                type="search"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Nom ou constructeur"
                autoComplete="off"
                className="typo-body min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-muted"
              />
            </label>

            {/* Pastilles de tri (même style que les filtres de l'écran Rechercher).
                -mx-6 px-6 : la rangée va jusqu'aux bords de l'écran. */}
            <div role="group" aria-label="Trier les avions" className="-mx-6 flex gap-2 overflow-x-auto px-6">
              {SORTS.map(({ id, label }) => {
                const active = sort === id;
                return (
                  // Bouton de 44 px de haut (cible tactile), pastille de 35 px dedans
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSort(id)}
                    className="flex min-h-11 shrink-0 items-center"
                  >
                    <span
                      className={`gloss rounded-full border px-3.5 py-2 text-sm leading-4.5
                                  ${active
                                    ? 'border-brand-navy bg-brand-navy font-semibold text-on-brand'
                                    : 'border-line bg-surface-raised font-medium text-ink'}`}
                    >
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Nombre de résultats pendant une recherche, annoncé par le lecteur d'écran */}
            {search !== '' && (
              <p aria-live="polite" className="typo-data text-ink-muted">
                {found.length} avion{found.length > 1 ? 's' : ''} sur {items.length}
              </p>
            )}
          </div>
        )}

        {tab === 'seen' && items.length === 0 && (
          <p className="typo-body text-ink-muted">
            Aucun avion vu en vrai pour l’instant. Appuie sur Scanner pour photographier ton premier avion.
          </p>
        )}

        {search !== '' && found.length === 0 && (
          <p className="typo-body text-ink-muted">
            Aucun avion de cet onglet ne correspond à « {query.trim()} ».
          </p>
        )}

        {groups.map((group, index) => (
          <section key={group.key} aria-label={group.label} className="flex flex-col gap-2.5">
            {/* Titre du groupe (tri par constructeur ou par rareté) */}
            {group.title && (
              <h3 className="flex items-center gap-2 text-ink">{group.title}</h3>
            )}

            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {group.items.map(({ aircraft, photoUrl }) => (
                <li key={aircraft.id}>
                  <HangarTile
                    aircraft={aircraft}
                    photoUrl={photoUrl}
                    mode={tab}
                    href={tab === 'seen' ? `/hangar/carte/${aircraft.id}` : `/avions/${aircraft.id}?depuis=hangar`}
                  />
                </li>
              ))}

              {/* Dernière case de la collection : ajouter un avion depuis la recherche */}
              {tab === 'collection' && search === '' && index === groups.length - 1 && (
                <li>
                  <Link
                    href="/recherche"
                    className="flex h-full min-h-47 flex-col items-center justify-center gap-2 rounded-lg
                               border-[1.5px] border-dashed border-brand-blue text-center text-[13px]
                               font-semibold text-brand-blue active:bg-brand-blue-soft"
                  >
                    <PlusIcon className="h-7 w-7" />
                    <span>Ajouter depuis<br />la recherche</span>
                  </Link>
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * Trie les avions et les range en groupes.
 * Renvoie toujours au moins un groupe (vide si aucun avion), pour que la case
 * « Ajouter depuis la recherche » de la collection ait une place.
 *
 * @param {object[]} items  { aircraft, photoUrl }, déjà dans l'ordre « Récents »
 * @param {string}   sort   'recent' | 'name' | 'manufacturer' | 'rarity'
 * @returns {{ key: string, label?: string, title?: JSX.Element, items: object[] }[]}
 */
function groupAndSort(items, sort) {
  if (sort === 'name') {
    return [{ key: 'tous', items: [...items].sort(byName) }];
  }

  if (sort === 'manufacturer') {
    // Un groupe par constructeur, groupes de A à Z, avions de A à Z dans chaque groupe
    const byMaker = new Map();
    for (const item of items) {
      const maker = item.aircraft.manufacturer?.trim() || UNKNOWN_MANUFACTURER;
      if (!byMaker.has(maker)) byMaker.set(maker, []);
      byMaker.get(maker).push(item);
    }
    const makers = [...byMaker.keys()].sort((a, b) => {
      // « Constructeur inconnu » toujours en dernier
      if (a === UNKNOWN_MANUFACTURER) return 1;
      if (b === UNKNOWN_MANUFACTURER) return -1;
      return compareFr(a, b);
    });
    const groups = makers.map(maker => {
      const list = byMaker.get(maker).sort(byName);
      return {
        key: `constructeur-${maker}`,
        label: maker,
        title: <GroupTitle text={maker} count={list.length} />,
        items: list,
      };
    });
    return groups.length > 0 ? groups : [{ key: 'vide', items: [] }];
  }

  if (sort === 'rarity') {
    // Un groupe par niveau, du plus rare (5) au plus courant (1)
    const groups = [5, 4, 3, 2, 1]
      .map(rarity => {
        const list = items.filter(item => item.aircraft.rarity === rarity).sort(byName);
        return {
          key: `rarete-${rarity}`,
          label: `Rareté ${rarity}`,
          title: (
            <>
              <RarityTag rarity={rarity} />
              <span className="typo-data text-ink-muted">
                {list.length} avion{list.length > 1 ? 's' : ''}
              </span>
            </>
          ),
          items: list,
        };
      })
      .filter(group => group.items.length > 0);
    return groups.length > 0 ? groups : [{ key: 'vide', items: [] }];
  }

  // 'recent' : l'ordre reçu de la page (le plus récent d'abord)
  return [{ key: 'tous', items }];
}

/** Titre d'un groupe : nom du constructeur et nombre d'avions. */
function GroupTitle({ text, count }) {
  return (
    <>
      <span className="typo-item-title">{text}</span>
      <span className="typo-data text-ink-muted">· {count}</span>
    </>
  );
}
