'use client';

/**
 * app/compte/AvatarPicker.js — choix de l'avatar dans « Mon compte »
 *
 * Grille des 10 avatars (lib/avatars.js). Toucher un avatar l'affiche tout
 * de suite comme choisi, puis l'enregistre (Server Action updateAvatar) ;
 * en cas d'échec, l'ancien choix revient avec un message.
 *
 * Props :
 *   current {number|null}  avatar enregistré
 */

import { useState, useTransition } from 'react';
import Avatar from '@/components/Avatar';
import { AVATARS } from '@/lib/avatars';
import { updateAvatar } from './actions';

export default function AvatarPicker({ current }) {
  const [selected, setSelected] = useState(current);
  const [error, setError] = useState(null);
  const [isPending, startTransition] = useTransition();

  function choose(id) {
    if (id === selected || isPending) return;
    const previous = selected;
    setSelected(id);
    setError(null);
    startTransition(async () => {
      const result = await updateAvatar(id);
      if (!result.ok) {
        setSelected(previous);
        setError(result.error);
      }
    });
  }

  return (
    <section aria-labelledby="choix-avatar" className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4">
      <h2 id="choix-avatar" className="typo-title-md text-ink">Choisis ton avatar</h2>

      <div role="radiogroup" aria-labelledby="choix-avatar" className="grid grid-cols-5 gap-2.5">
        {AVATARS.map(avatar => {
          const checked = avatar.id === selected;
          return (
            <button
              key={avatar.id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => choose(avatar.id)}
              className={`flex aspect-square min-h-11 items-center justify-center rounded-full p-0.5
                          ${checked ? 'ring-[3px] ring-brand-blue' : 'active:bg-brand-blue-soft'}`}
            >
              <Avatar avatar={avatar.id} size={52} className="h-full! w-full!" />
            </button>
          );
        })}
      </div>

      <p aria-live="polite" className={`typo-body-sm min-h-5 ${error ? 'text-danger' : 'text-ink-muted'}`}>
        {error ?? (isPending ? 'Enregistrement…' : 'Visible des autres joueurs dans le classement.')}
      </p>
    </section>
  );
}
