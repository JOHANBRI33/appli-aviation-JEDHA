/**
 * components/ScanHero.js
 *
 * Le gros bouton rond « Scanner » de l'accueil, façon Shazam : un rond bleu
 * avec l'appareil photo, entouré de deux ondes radar qui s'élargissent en
 * boucle (animation scan-ring de app/globals.css, coupée si l'utilisateur a
 * demandé moins d'animations), puis une phrase et le lien « Importer une
 * photo ». Les deux mènent à /photo, qui propose appareil photo et galerie.
 *
 * Props :
 *   label {string}  texte dans le rond (« SCANNER »)
 *   text  {string}  phrase sous le rond
 */

import Link from 'next/link';
import { CameraIcon, ImageIcon } from '@/components/icons';

export default function ScanHero({ label = 'Scanner', text }) {
  return (
    <div className="flex flex-col items-center gap-2.5 py-1">
      <div className="relative flex h-50 w-50 items-center justify-center">
        {/* Ondes radar (décor) */}
        <span aria-hidden="true" className="absolute inset-0 rounded-full border-3 border-brand-blue opacity-25 motion-safe:animate-scan-ring" />
        <span aria-hidden="true" className="absolute inset-0 rounded-full border-3 border-brand-blue opacity-0 motion-safe:animate-scan-ring motion-safe:[animation-delay:1.2s]" />
        <span aria-hidden="true" className="absolute inset-4 rounded-full bg-brand-blue-soft" />
        <Link
          href="/photo"
          className="relative flex h-36 w-36 flex-col items-center justify-center gap-1 rounded-full bg-brand-blue
                     font-display text-lg font-bold tracking-wide text-on-brand uppercase shadow-scan
                     active:bg-brand-blue-strong btn-3d btn-shine"
        >
          <CameraIcon className="h-13 w-13" />
          {label}
        </Link>
      </div>
      {text && <p className="typo-body text-center font-semibold text-ink">{text}</p>}
      <Link href="/photo" className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-blue">
        <ImageIcon className="h-4.5 w-4.5" />
        Importer une photo
      </Link>
    </div>
  );
}
