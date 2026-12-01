'use client';

/**
 * components/ServiceWorkerRegister.js
 *
 * Enregistre le service worker (public/sw.js), qui affiche une page « Pas de
 * connexion » quand le téléphone est hors réseau. Nécessaire pour l'appli
 * Android (APK généré avec PWABuilder). Placé une fois dans app/layout.js.
 *
 * En production seulement : en développement, un service worker garde
 * d'anciennes versions des pages et complique les tests.
 */

import { useEffect } from 'react';

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(error => {
      // Sans service worker, l'appli marche quand même (sans page hors ligne)
      console.warn('Service worker non enregistré :', error);
    });
  }, []);

  return null;
}
