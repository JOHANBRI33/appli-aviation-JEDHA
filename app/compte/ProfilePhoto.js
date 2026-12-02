'use client';

/**
 * app/compte/ProfilePhoto.js — « Ma photo » dans « Mon compte »
 *
 * « Utiliser ma photo » (ou « Changer ma photo ») : la photo choisie est
 * vérifiée (JPEG, WebP ou PNG, 5 Mo maximum), réduite et recadrée au centre
 * en carré de 512 px dans le navigateur, puis envoyée (lib/profile-photo.js).
 * « Supprimer ma photo » : efface le fichier et revient à l'avatar.
 * Ensuite, router.refresh() redemande la page au serveur : la carte
 * d'identité et le rond de la barre du haut affichent le nouveau rond.
 *
 * Props :
 *   hasPhoto {boolean}  une photo est enregistrée
 */

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ACCEPTED_TYPES, checkFile, prepareProfilePhoto, removeProfilePhoto, uploadProfilePhoto } from '@/lib/profile-photo';

export default function ProfilePhoto({ hasPhoto }) {
  const router = useRouter();
  const inputRef = useRef(null);
  // 'idle' | 'sending' | 'removing'
  const [step, setStep] = useState('idle');
  const [error, setError] = useState(null);
  const busy = step !== 'idle';

  async function onFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // permet de rechoisir la même photo
    if (!file) return;

    const problem = checkFile(file);
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setStep('sending');
    let photo;
    try {
      photo = await prepareProfilePhoto(file);
    } catch (err) {
      console.warn('Photo de profil illisible :', err);
      setError('Ton navigateur n’arrive pas à lire cette photo. Essaie avec une autre, en JPEG.');
      setStep('idle');
      return;
    }

    const result = await uploadProfilePhoto(photo);
    if (!result.ok) setError(result.error);
    else router.refresh();
    setStep('idle');
  }

  async function onRemove() {
    setError(null);
    setStep('removing');
    const result = await removeProfilePhoto();
    if (!result.ok) setError(result.error);
    else router.refresh();
    setStep('idle');
  }

  return (
    <section aria-labelledby="ma-photo" className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4">
      <div className="flex flex-col gap-1">
        <h2 id="ma-photo" className="typo-title-md text-ink">Ma photo</h2>
        <p className="typo-body-sm text-ink-muted">
          Visible uniquement par toi. Les autres joueurs voient ton avatar.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        className="hidden"
        onChange={onFileChange}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="typo-label flex h-12 w-full items-center justify-center rounded-md border-[1.5px] border-line
                   bg-surface-raised px-5 text-ink active:bg-brand-blue-soft disabled:opacity-60"
      >
        {step === 'sending' ? 'Envoi en cours…' : hasPhoto ? 'Changer ma photo' : 'Utiliser ma photo'}
      </button>
      {hasPhoto && (
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="mx-auto flex min-h-11 items-center px-3 text-sm font-semibold text-danger disabled:opacity-60"
        >
          {step === 'removing' ? 'Suppression…' : 'Supprimer ma photo'}
        </button>
      )}

      {error && <p role="alert" className="typo-body-sm text-danger">{error}</p>}
    </section>
  );
}
