'use client';

/**
 * app/calendrier/CarteMusees.js — la carte de l'onglet Musées (Leaflet, OpenStreetMap)
 *
 * Chargée seulement dans le navigateur (next/dynamic, ssr: false, voir
 * MuseesClient.js). Montre le point de départ (ma position ou la ville
 * choisie) et les musées de la liste ; la carte se recadre pour tous les voir.
 * Sans point de départ, elle montre toute la France.
 *
 * Retour arrière : même correction que la carte du Ciel (app/ciel/CarteCiel.js) :
 * la carte change de clé chaque fois que Next cache la page.
 *
 * Props :
 *   museums    {object[]}               musées affichés ({ id, name, lat, lon, distanceKm? })
 *   origin     {{ lat, lon }|null}      point de départ
 *   selectedId {string|null}            musée choisi
 *   onSelect   {function}               appelée avec l'id du musée touché
 */

import 'leaflet/dist/leaflet.css';
import { useEffect, useLayoutEffect, useState } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, TileLayer, useMap } from 'react-leaflet';
import MuseumMarkers from '@/components/MuseumMarkers';

const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

// France métropolitaine, quand il n'y a ni position ni ville
const FRANCE = [[42.3, -4.8], [51.1, 8.2]];

/** Recadre la carte sur le point de départ et les musées affichés. */
function FitBounds({ museums, origin }) {
  const map = useMap();
  useEffect(() => {
    const points = museums.map(m => [m.lat, m.lon]);
    if (origin) points.push([origin.lat, origin.lon]);
    if (points.length === 0) {
      map.fitBounds(FRANCE);
    } else if (points.length === 1) {
      map.setView(points[0], 11);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 12 });
    }
  }, [map, museums, origin]);
  return null;
}

/** Le musée choisi depuis la liste est amené au centre de la carte. */
function PanToSelected({ museums, selectedId }) {
  const map = useMap();
  useEffect(() => {
    const museum = museums.find(m => m.id === selectedId);
    if (museum) map.panTo([museum.lat, museum.lon]);
  }, [map, museums, selectedId]);
  return null;
}

export default function CarteMusees({ museums, origin, selectedId, onSelect }) {
  const [mapKey, setMapKey] = useState(0);
  useLayoutEffect(() => () => setMapKey(key => key + 1), []);

  return (
    <MapContainer
      key={mapKey}
      bounds={FRANCE}
      className="h-full w-full"
      scrollWheelZoom={false} // la page reste défilable à la molette
    >
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution={ATTRIBUTION} maxZoom={19} />
      <FitBounds museums={museums} origin={origin} />
      <PanToSelected museums={museums} selectedId={selectedId} />

      {origin && (
        <CircleMarker
          center={[origin.lat, origin.lon]}
          radius={7}
          pathOptions={{ className: 'stroke-surface-raised fill-brand-blue', weight: 3, fillOpacity: 1 }}
          interactive={false}
        />
      )}
      <MuseumMarkers museums={museums} selectedId={selectedId} onSelect={onSelect} />
    </MapContainer>
  );
}
