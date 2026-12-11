'use client';

/**
 * components/TopNav.js
 *
 * Barre de navigation du HAUT, pour les grands écrans (ordinateur, à partir
 * de 1024 px : préfixe lg: de Tailwind). Sur téléphone, c'est la barre du bas
 * (components/BottomNav.js) qui s'affiche à la place.
 *
 * Logo et nom de l'appli · Accueil · Hangar · Ciel · Recherche · Calendrier · Classement ·
 * bouton « Importer » (pour les photos d'un appareil photo) ·
 * rond « Mon compte » (photo, avatar ou initiale de l'utilisateur, icône pour
 * un visiteur : components/AccountBadge.js, reçu tout fait de app/layout.js).
 * Placée une seule fois dans app/layout.js, avant le contenu de la page.
 */

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CameraIcon } from '@/components/icons';

// Libellés courts : la barre doit tenir sur une ligne dès 1024 px.
// « Ciel » à côté de « Hangar » : les deux écrans du repérage.
const LINKS = [
  { href: '/',           label: 'Accueil' },
  { href: '/hangar',     label: 'Hangar' },
  { href: '/ciel',       label: 'Ciel' },
  { href: '/recherche',  label: 'Recherche' },
  { href: '/calendrier', label: 'Calendrier' },
  { href: '/classement', label: 'Classement' },
];

// « Importer » touché alors qu'on est déjà sur /photo : un lien vers la même
// adresse ne remet pas l'écran à zéro (il resterait sur « +100 »). On envoie
// donc ce signal, écouté par app/photo/PhotoClient.js, qui repart de zéro.
export const NEW_PHOTO_EVENT = 'flighthunter:nouvelle-photo';

// Écrans sans barre (début du chemin)
const HIDDEN_ON = ['/labo', '/connexion', '/inscription'];

function isActive(pathname, href) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href);
}

export default function TopNav({ account }) {
  const pathname = usePathname();
  if (HIDDEN_ON.some(prefix => pathname.startsWith(prefix))) return null;

  return (
    <header className="sticky top-0 z-20 hidden border-b border-line bg-surface-raised lg:block">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-8 px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Flight Hunter, accueil">
          <Image src="/logo-flight-hunter.png" alt="" width={55} height={30} />
          <span className="font-display text-[22px] font-bold whitespace-nowrap text-ink uppercase">Flight Hunter</span>
        </Link>

        <nav aria-label="Navigation principale" className="flex flex-1 items-center gap-1">
          {LINKS.map(({ href, label }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center whitespace-nowrap rounded-md px-3.5 text-[15px]
                            ${active ? 'bg-brand-blue-soft font-semibold text-brand-blue-strong' : 'font-medium text-ink-muted hover:text-ink'}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <Link
          href="/photo"
          title="Importer une photo"
          onClick={event => {
            if (pathname !== '/photo') return; // ailleurs : le lien s'ouvre normalement
            event.preventDefault();
            window.dispatchEvent(new Event(NEW_PHOTO_EVENT));
          }}
          className="typo-label flex h-11 items-center gap-2 whitespace-nowrap rounded-md bg-brand-blue px-4 text-on-brand hover:bg-brand-blue-strong btn-3d"
        >
          <CameraIcon className="h-5 w-5" />
          Importer
        </Link>

        <Link
          href="/compte"
          aria-label="Mon compte"
          title="Mon compte"
          aria-current={pathname.startsWith('/compte') ? 'page' : undefined}
          className={`-ml-4 flex h-11 w-11 items-center justify-center rounded-full hover:bg-brand-blue-soft
                      ${pathname.startsWith('/compte') ? 'text-brand-blue ring-2 ring-brand-blue' : 'text-brand-navy'}`}
        >
          {account}
        </Link>
      </div>
    </header>
  );
}
