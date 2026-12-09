/**
 * components/LegalFooter.js
 *
 * Bas de page avec les liens légaux (mentions légales, confidentialité, CGU,
 * contact). Placé en bas de l'accueil et de « Mon compte » (la barre du bas
 * de l'appli n'a pas de place pour eux).
 *
 * Props :
 *   className {string}  marges autour du bas de page
 */

import Link from 'next/link';
import { LEGAL, LEGAL_LINKS } from '@/lib/legal';

export default function LegalFooter({ className = '' }) {
  return (
    <footer className={`flex flex-col items-center gap-1 text-center ${className}`}>
      <nav aria-label="Informations légales">
        <ul className="flex flex-wrap justify-center gap-x-1">
          {LEGAL_LINKS.map(link => (
            <li key={link.href}>
              {/* Cible tactile de 44 px de haut */}
              <Link href={link.href} className="typo-body-sm inline-flex min-h-11 items-center px-2 font-medium text-ink">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="typo-data text-ink-muted">© 2026 {LEGAL.siteName}</p>
    </footer>
  );
}
