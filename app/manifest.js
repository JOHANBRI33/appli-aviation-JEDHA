// Manifest PWA généré automatiquement par Next.js à l'URL /manifest.webmanifest
// Permet d'installer l'appli sur l'écran d'accueil d'un téléphone.
// Couleurs et icônes : charte graphique Flight Hunter.
// Sert aussi de base à l'appli Android (APK généré par PWABuilder à partir de
// https://www.flighthunter.net) : garder `id` et `start_url` stables.

export default function manifest() {
  return {
    id: '/',
    name: 'Flight Hunter',
    short_name: 'Flight Hunter',
    description: 'Repère. Identifie. Collectionne. Identifie les avions et constitue ton Hangar.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'fr',
    dir: 'ltr',
    categories: ['entertainment', 'travel', 'education'],
    background_color: '#f4f7fc', // surface
    theme_color: '#1e5bff',      // brand-blue
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      // Version avec marge pour les icônes rondes ou découpées d'Android
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
