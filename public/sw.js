/*
 * public/sw.js — service worker de Flight Hunter (servi à /sw.js)
 *
 * Un seul rôle : quand le téléphone n'a pas de réseau, afficher la page
 * « Pas de connexion » (public/hors-ligne.html) au lieu de la page d'erreur
 * du navigateur. Chrome l'exige pour l'appli Android (Trusted Web Activity) :
 * sans page hors ligne, l'appli est considérée comme plantée.
 *
 * Volontairement minimal : aucune page de l'appli, aucune photo ni réponse
 * d'API n'est mise en cache (pas de risque d'afficher le Hangar d'un autre
 * compte, ni des données périmées). Seules les navigations sont interceptées.
 *
 * Changer CACHE ('…-v2') après une modification de hors-ligne.html.
 */

const CACHE = 'flight-hunter-hors-ligne-v1'
const OFFLINE_URL = '/hors-ligne.html'

// Installation : on garde une copie de la page hors ligne
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
  )
  self.skipWaiting()
})

// Activation : on supprime les anciennes copies
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
  )
  self.clients.claim()
})

// Navigation vers une page : réseau d'abord ; sans réseau, la page hors ligne.
// Tout le reste (API, images, scripts) passe directement, sans intervention.
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)))
})
