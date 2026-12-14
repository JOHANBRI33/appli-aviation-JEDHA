'use client';

/**
 * app/ciel/CarteCiel.js — la carte Leaflet (tuiles OpenStreetMap)
 *
 * Leaflet a besoin de `window` : ce fichier est chargé seulement dans le
 * navigateur, par next/dynamic avec ssr: false (voir CielClient.js).
 *
 * Affiche : la position (point bleu), le cercle de 50 km, et chaque avion
 * orienté selon son cap. Bleu = dans notre catalogue, gris = inconnu,
 * bleu nuit = avion sélectionné ; un avion au sol est plus pâle.
 *
 * Les crédits OpenStreetMap et adsb.lol (licence ODbL) sont dans le
 * contrôle d'attribution de Leaflet, toujours visible en bas à droite.
 *
 * Props :
 *   center      {{ lat, lon }}  position de l'utilisateur (ou Mérignac)
 *   radiusKm    {number}        rayon du cercle
 *   aircraft    {Array}         avions renvoyés par /api/ciel
 *   selectedHex {string|null}   avion sélectionné
 *   onSelect    {function}      appelée avec le hex de l'avion touché
 *   label       {function}      nom à afficher pour un avion (bulle d'aide)
 *   showPlanes  {boolean}       afficher les avions (bouton « Avions »)
 *   museums     {object[]}      musées à afficher (vide = bouton « Musées » éteint)
 *   selectedMuseumId {string|null} musée sélectionné
 *   onSelectMuseum   {function}    appelée avec l'id du musée touché
 *
 * Retour arrière : Next 16 ne démonte pas une page quand on la quitte, il la
 * cache (composant <Activity> de React) et la réaffiche au retour. React
 * nettoie alors les effets, et react-leaflet détruit la carte, mais garde
 * le même <div> : au retour, Leaflet refusait de s'y réinstaller (« Map
 * container is being reused by another instance ») et la page plantait.
 * Correction : chaque fois que la page est cachée, la carte change de clé
 * (key) : React remplace l'ancien <div> par un neuf, et la carte Leaflet
 * n'y est créée qu'au retour sur la page.
 */

import 'leaflet/dist/leaflet.css';
import { useEffect, useLayoutEffect, useState } from 'react';
import L from 'leaflet';
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, useMap } from 'react-leaflet';
import MuseumMarkers from '@/components/MuseumMarkers';

const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'
  + ' · Vols : <a href="https://adsb.lol" target="_blank" rel="noopener noreferrer">adsb.lol</a>'
  + ' (<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL</a>)';

// Silhouette d'avion pointée vers le nord (cap 0°), tournée selon le cap
const PLANE_PATH =
  'M12 2c.8 0 1.5.7 1.5 1.5V9l7 4v2l-7-2v4.5l2 1.5v1.5l-3.5-1-3.5 1V19l2-1.5V13l-7 2v-2l7-4V3.5C10.5 2.7 11.2 2 12 2z';

// Les icônes sont recréées seulement quand leur aspect change (cap arrondi à 5°)
const iconCache = new Map();

function planeIcon(track, { known, selected, onGround }) {
  const angle = Math.round((track ?? 0) / 5) * 5;
  const key = `${angle}-${known}-${selected}-${onGround}`;
  if (iconCache.has(key)) return iconCache.get(key);

  const color = selected ? 'text-brand-navy' : known ? 'text-brand-blue' : 'text-ink-muted';
  const size = selected ? 34 : 26;
  const icon = L.divIcon({
    className: '', // pas le carré blanc par défaut de Leaflet
    iconSize: [44, 44], // cible tactile de 44 px
    iconAnchor: [22, 22],
    html: `<span class="flex h-11 w-11 items-center justify-center ${color} ${onGround ? 'opacity-60' : ''}">
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" style="transform: rotate(${angle}deg)"
        class="fill-current stroke-surface-raised" stroke-width="1" aria-hidden="true">
        <path d="${PLANE_PATH}" />
      </svg>
    </span>`,
  });
  iconCache.set(key, icon);
  return icon;
}

/** Recentre la carte (cercle de 50 km entier) quand la position change. */
function FitToCircle({ lat, lon, radiusKm }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(L.latLng(lat, lon).toBounds(radiusKm * 2000));
  }, [map, lat, lon, radiusKm]);
  return null;
}

/** Préfixe d'attribution sans le drapeau ajouté par Leaflet 1.9. */
function AttributionPrefix() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');
  }, [map]);
  return null;
}

export default function CarteCiel({
  center, radiusKm, aircraft, selectedHex, onSelect, label,
  showPlanes = true, museums = [], selectedMuseumId = null, onSelectMuseum = () => {},
}) {
  // Numéro de la carte, augmenté chaque fois que la page est cachée (voir le
  // commentaire du haut). useLayoutEffect : le nettoyage a lieu juste avant
  // que la page soit cachée.
  const [mapKey, setMapKey] = useState(0);
  useLayoutEffect(() => () => setMapKey(key => key + 1), []);

  return (
    <MapContainer
      key={mapKey}
      center={[center.lat, center.lon]}
      zoom={9}
      className="ciel-map h-full w-full"
      scrollWheelZoom={false} // la page reste défilable à la molette
    >
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution={ATTRIBUTION} maxZoom={19} />
      <AttributionPrefix />
      <FitToCircle lat={center.lat} lon={center.lon} radiusKm={radiusKm} />

      {/* Zone couverte, puis la position de l'utilisateur */}
      <Circle
        center={[center.lat, center.lon]}
        radius={radiusKm * 1000}
        pathOptions={{ className: 'stroke-brand-blue fill-brand-blue', weight: 1.5, dashArray: '6 6', fillOpacity: 0.04 }}
        interactive={false}
      />
      <CircleMarker
        center={[center.lat, center.lon]}
        radius={7}
        pathOptions={{ className: 'stroke-surface-raised fill-brand-blue', weight: 3, fillOpacity: 1 }}
        interactive={false}
      />

      {/* Musées sous les avions (les avions bougent, on doit pouvoir les toucher) */}
      <MuseumMarkers museums={museums} selectedId={selectedMuseumId} onSelect={onSelectMuseum} />

      {showPlanes && aircraft.map(plane => (
        <Marker
          key={plane.hex}
          position={[plane.lat, plane.lon]}
          icon={planeIcon(plane.track, {
            known: Boolean(plane.catalogue),
            selected: plane.hex === selectedHex,
            onGround: plane.onGround,
          })}
          title={label(plane)}
          alt={label(plane)}
          zIndexOffset={plane.hex === selectedHex ? 1000 : 0}
          eventHandlers={{ click: () => onSelect(plane.hex) }}
        />
      ))}
    </MapContainer>
  );
}
