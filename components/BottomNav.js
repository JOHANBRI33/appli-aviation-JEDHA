'use client';

/**
 * components/BottomNav.js
 *
 * Barre de navigation du bas (composant « Navigation » du Figma « Écrans MVP »).
 * Placée une seule fois dans app/layout.js, après le contenu de la page.
 *
 * - Accueil · Hangar · Classement · [Scanner] · Ciel · Recherche · Calendrier
 *   (Classement et Ciel ajoutés le 10/12/2026, retirés de l'accueil) : 6 onglets
 *   qui se partagent la largeur, avec des cibles de 44 px minimum.
 * - L'onglet de l'écran en cours est en brand-blue (usePathname).
 * - Masquée sur ordinateur (lg:hidden) : components/TopNav.js la remplace en haut.
 * - Masquée sur les écrans plein écran (HIDDEN_ON) : scan, fiche avion, labo.
 * - « sticky bottom-0 » : elle reste collée en bas quand la page défile, sans
 *   recouvrir la fin du contenu (pas besoin de marge en bas des pages).
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HouseIcon, WarehouseIcon, TrophyIcon, CameraIcon, RadarIcon, SearchIcon, CalendarIcon } from '@/components/icons';

// Onglets à gauche et à droite du bouton Scanner
const LEFT_TABS = [
  { href: '/',       label: 'Accueil', Icon: HouseIcon },
  { href: '/hangar', label: 'Hangar',  Icon: WarehouseIcon },
  { href: '/classement', label: 'Classement', Icon: TrophyIcon },
];
const RIGHT_TABS = [
  { href: '/ciel',       label: 'Ciel',       Icon: RadarIcon },
  { href: '/recherche',  label: 'Recherche',  Icon: SearchIcon },
  { href: '/calendrier', label: 'Calendrier', Icon: CalendarIcon },
];

// Écrans où la barre n'apparaît pas (début du chemin)
const HIDDEN_ON = ['/photo', '/avions', '/labo', '/hangar/carte'];

function isActive(pathname, href) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href);
}

function Tab({ href, label, Icon, active }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-11 min-w-11 flex-auto flex-col items-center justify-center gap-1 text-center text-[10px] leading-none
                  ${active ? 'font-semibold text-brand-blue' : 'font-medium text-ink-muted'}`}
    >
      <Icon className="size-5 shrink-0" />
      <span className="max-w-full hyphens-auto wrap-anywhere">{label}</span>
    </Link>
  );
}

export default function BottomNav() {
  const pathname = usePathname();
  if (HIDDEN_ON.some(prefix => pathname.startsWith(prefix))) return null;

  return (
    <nav
      aria-label="Navigation principale"
      className="@container sticky bottom-0 z-10 border-t border-line bg-surface-raised lg:hidden"
    >
      <div
        className="mx-auto flex min-h-[86px] max-w-md items-start px-1 pt-2.5 @max-[316px]:grid @max-[316px]:grid-cols-4 @max-[316px]:gap-y-1
                   pb-[env(safe-area-inset-bottom)]"
      >
        {LEFT_TABS.map(tab => (
          <Tab key={tab.href} {...tab} active={isActive(pathname, tab.href)} />
        ))}

        {/* Bouton Scanner : rond bleu au centre, avec un halo qui respire (scan-halo).
            Caché sur l'accueil, qui a déjà son gros bouton Scanner (ScanHero). */}
        {pathname !== '/' && (
        <Link
          href="/photo?camera=1"
          aria-label="Scanner un avion"
          className="flex size-11 shrink-0 items-center justify-center justify-self-center rounded-full bg-brand-blue min-[375px]:size-14
                     text-on-brand shadow-scan active:bg-brand-blue-strong btn-3d scan-halo"
        >
          <CameraIcon className="h-6 w-6" />
        </Link>
        )}

        {RIGHT_TABS.map(tab => (
          <Tab key={tab.href} {...tab} active={isActive(pathname, tab.href)} />
        ))}
      </div>
    </nav>
  );
}
