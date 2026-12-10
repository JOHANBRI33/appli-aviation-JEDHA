'use client';

/**
 * components/MuseumMarkers.js — les musées d'aviation sur une carte Leaflet
 *
 * Utilisé par la carte de l'onglet Musées du Calendrier
 * (app/calendrier/CarteMusees.js) et par la carte du Ciel (app/ciel/CarteCiel.js).
 * À placer dans un <MapContainer> (react-leaflet), donc chargé seulement
 * dans le navigateur.
 *
 * Chaque musée est une pastille blanche façon Airbnb : l'icône « musée » et,
 * si on la connaît, la distance (« 8 km »). Musée choisi : pastille bleu nuit.
 *
 * Props :
 *   museums    {object[]}     musées ({ id, name, lat, lon, distanceKm? })
 *   selectedId {string|null}  musée choisi
 *   onSelect   {function}     appelée avec l'id du musée touché
 */

import L from 'leaflet';
import { Marker } from 'react-leaflet';
import { formatKm } from '@/lib/distance';

// Icône Lucide « landmark », en texte pour la pastille HTML de Leaflet
const LANDMARK_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M10 18v-7M14 18v-7M18 18v-7M6 18v-7M3 22h18"/>
  <path d="M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z"/>
</svg>`;

// Les icônes sont recréées seulement quand leur aspect change
const iconCache = new Map();

function museumIcon(text, selected) {
  const key = `${text}-${selected}`;
  if (iconCache.has(key)) return iconCache.get(key);

  const colors = selected
    ? 'bg-brand-navy text-on-brand'
    : 'bg-surface-raised text-brand-navy';
  const icon = L.divIcon({
    className: '', // pas le carré blanc par défaut de Leaflet
    iconSize: [44, 44], // cible tactile de 44 px
    iconAnchor: [22, 22],
    html: `<span class="flex h-11 w-11 items-center justify-center overflow-visible">
      <span class="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-line px-2 py-1
                   text-xs font-bold shadow-tab ${colors}">
        ${LANDMARK_SVG}${text ? `<span>${text}</span>` : ''}
      </span>
    </span>`,
  });
  iconCache.set(key, icon);
  return icon;
}

export default function MuseumMarkers({ museums, selectedId, onSelect }) {
  return museums.map(museum => {
    const selected = museum.id === selectedId;
    const text = museum.distanceKm != null ? formatKm(museum.distanceKm) : '';
    return (
      <Marker
        key={museum.id}
        position={[museum.lat, museum.lon]}
        icon={museumIcon(text, selected)}
        title={museum.name}
        alt={`Musée : ${museum.name}`}
        // Le musée choisi passe au-dessus des autres pastilles
        zIndexOffset={selected ? 1000 : 0}
        eventHandlers={{ click: () => onSelect(museum.id) }}
      />
    );
  });
}
