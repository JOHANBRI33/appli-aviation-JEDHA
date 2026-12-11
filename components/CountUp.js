'use client';

/**
 * components/CountUp.js
 *
 * Nombre qui défile de 0 jusqu'à sa valeur (score du Hangar, « +50 » de la
 * récompense). L'animation dure `duration` ms et ralentit à la fin.
 *
 * Accessibilité : le lecteur d'écran lit seulement la valeur finale (texte
 * caché), jamais les chiffres qui défilent. Si l'utilisateur a demandé moins
 * d'animations (réglage du téléphone), la valeur s'affiche tout de suite.
 *
 * Props :
 *   value     {number}  valeur finale
 *   duration  {number}  durée en ms (1200 par défaut)
 *   delay     {number}  attente avant de démarrer, en ms (0 par défaut)
 */

import { useEffect, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/reduced-motion';

const numberFr = new Intl.NumberFormat('fr-FR');

export default function CountUp({ value, duration = 1200, delay = 0 }) {
  const [shown, setShown] = useState(0);
  // Sur le serveur : 0 puis le défilement, comme avant
  const reducedMotion = usePrefersReducedMotion(false);
  const target = Number(value) || 0;
  // Moins d'animations, ou rien à faire défiler : la valeur tout de suite
  const instant = reducedMotion || target === 0;

  useEffect(() => {
    if (instant) return;

    let frame;
    let start;
    const step = now => {
      start ??= now;
      const progress = Math.min((now - start) / duration, 1);
      // Ralentit à la fin (ease-out cubique)
      const eased = 1 - (1 - progress) ** 3;
      setShown(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    const timer = setTimeout(() => { frame = requestAnimationFrame(step); }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(frame); };
  }, [target, instant, duration, delay]);

  return (
    <>
      <span aria-hidden="true" className="tabular-nums">{numberFr.format(instant ? target : shown)}</span>
      <span className="sr-only">{numberFr.format(Number(value) || 0)}</span>
    </>
  );
}
