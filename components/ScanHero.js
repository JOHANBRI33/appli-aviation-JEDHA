/**
 * components/ScanHero.js
 *
 * Le très gros bouton rond « Scanner » de l'accueil, façon Shazam (décision
 * d'équipe du 10/12/2026) : on ouvre l'appli, on appuie au centre, et
 * l'appareil photo s'ouvre tout de suite (/photo?camera=1). Autour, deux ondes
 * radar qui s'élargissent en boucle (animation scan-ring de app/globals.css,
 * coupée si l'utilisateur a demandé moins d'animations). Dessous, une phrase
 * et le lien « Importer une photo » (/photo : choix appareil photo ou galerie).
 *
 * Props :
 *   label {string}  texte dans le rond (« SCANNER »)
 *   text  {string}  phrase sous le rond
 */

import Link from 'next/link';
import { CameraIcon, ImageIcon } from '@/components/icons';

export default function ScanHero({ label = 'Scanner', text }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative flex h-72 w-72 items-center justify-center">
        {/* Ondes radar (décor) */}
        <span aria-hidden="true" className="absolute inset-0 rounded-full border-3 border-brand-blue opacity-25 motion-safe:animate-scan-ring" />
        <span aria-hidden="true" className="absolute inset-0 rounded-full border-3 border-brand-blue opacity-0 motion-safe:animate-scan-ring motion-safe:[animation-delay:1.2s]" />
        <span aria-hidden="true" className="absolute inset-5 rounded-full bg-brand-blue-soft" />
        <Link
          href="/photo?camera=1"
          aria-label={`${label} : ouvrir l’appareil photo`}
          className="relative flex h-52 w-52 flex-col items-center justify-center gap-1.5 rounded-full bg-brand-blue
                     font-display text-2xl font-bold tracking-wide text-on-brand uppercase shadow-scan
                     active:bg-brand-blue-strong btn-3d btn-shine"
        >
          <CameraIcon className="h-18 w-18" strokeWidth={1.8} />
          {label}
        </Link>
      </div>
      {text && <p className="typo-body-lg text-center font-semibold text-ink">{text}</p>}
      <Link href="/photo" className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-blue">
        <ImageIcon className="h-4.5 w-4.5" />
        Importer une photo
      </Link>
    </div>
  );
}
