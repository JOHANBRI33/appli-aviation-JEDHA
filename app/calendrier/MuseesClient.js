'use client';

/**
 * app/calendrier/MuseesClient.js — onglet « Musées » du Calendrier
 *
 * Les musées d'aviation de France, façon Airbnb (décision d'équipe du
 * 10/12/2026) :
 *   - « Où vas-tu ? » : on tape une ville (suggestions de /api/lieux), ou
 *     « Près de moi » (position du téléphone, gardée seulement en mémoire de
 *     la page, jamais envoyée à nos serveurs : la distance est calculée ici) ;
 *   - la distance autour (25, 50, 100 ou 300 km) ;
 *   - la carte avec une pastille par musée (CarteMusees.js), puis la liste.
 * Sans point de départ : tous les musées, par ordre alphabétique.
 *
 * Props :
 *   museums  {object[]}  musées relus (lib/musees.js), triés par nom
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { distanceKm, formatKm } from '@/lib/distance';
import { ExternalLinkIcon, LandmarkIcon, LocateIcon, MapPinIcon, NavigationIcon, SearchIcon } from '@/components/icons';

const CarteMusees = dynamic(() => import('./CarteMusees'), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center typo-body-sm text-ink-muted">Chargement de la carte…</div>,
});

const RADII_KM = [25, 50, 100, 300];
const DEFAULT_RADIUS_KM = 100;

const CHIP =
  'gloss flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-raised px-3.5 text-[13px] font-semibold text-brand-blue';

/** Lien « Itinéraire » : l'appli de cartes du téléphone (Google Maps ou Plans) s'ouvre. */
const directionsUrl = museum =>
  `https://www.google.com/maps/dir/?api=1&destination=${museum.lat},${museum.lon}`;

export default function MuseesClient({ museums }) {
  // Point de départ : { lat, lon, label, kind: 'me' | 'city' } ou null
  const [origin, setOrigin] = useState(null);
  const [radius, setRadius] = useState(DEFAULT_RADIUS_KM);
  const [selectedId, setSelectedId] = useState(null);
  const [geoMessage, setGeoMessage] = useState(null);
  const listRef = useRef(null);

  // Musées affichés : dans le rayon, du plus proche au plus loin.
  // useMemo : la carte ne se recadre que si la liste change vraiment.
  const shown = useMemo(() => {
    if (!origin) return museums;
    return museums
      .map(museum => ({ ...museum, distanceKm: distanceKm(origin, museum) }))
      .filter(museum => museum.distanceKm <= radius)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [museums, origin, radius]);

  if (museums.length === 0) return <NoMuseums />;

  function nearMe() {
    if (!('geolocation' in navigator)) {
      setGeoMessage('Ton appareil ne donne pas sa position. Tape plutôt une ville.');
      return;
    }
    setGeoMessage('Localisation en cours…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setOrigin({ lat: coords.latitude, lon: coords.longitude, label: 'toi', kind: 'me' });
        setGeoMessage(null);
        setSelectedId(null);
      },
      err => setGeoMessage(err.code === err.PERMISSION_DENIED
        ? 'Localisation refusée. Tape plutôt une ville.'
        : 'Position introuvable. Tape plutôt une ville.'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  function chooseCity(place) {
    setOrigin({ lat: place.lat, lon: place.lon, label: place.name, kind: 'city' });
    setGeoMessage(null);
    setSelectedId(null);
  }

  // Pastille touchée sur la carte : la carte du musée défile jusqu'à l'écran
  function selectFromMap(id) {
    setSelectedId(id);
    listRef.current?.querySelector(`[data-museum="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  return (
    <div className="flex flex-col gap-3">
      <CitySearch
        origin={origin}
        onChoose={chooseCity}
        onNearMe={nearMe}
        onClear={() => { setOrigin(null); setSelectedId(null); }}
      />
      {geoMessage && <p className="typo-body-sm text-ink-muted" aria-live="polite">{geoMessage}</p>}

      {/* Distance autour du point de départ */}
      {origin && (
        <div role="group" aria-label="Distance autour" className="-mx-6 flex gap-2 overflow-x-auto px-6">
          {RADII_KM.map(km => {
            const active = radius === km;
            return (
              <button key={km} type="button" aria-pressed={active} onClick={() => setRadius(km)} className="flex min-h-11 shrink-0 items-center">
                <span className={`gloss rounded-full border px-3.5 py-2 text-sm leading-4.5
                                  ${active ? 'border-brand-navy bg-brand-navy font-semibold text-on-brand' : 'border-line bg-surface-raised font-medium text-ink'}`}>
                  {km} km
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* isolate : les calques de Leaflet restent sous les barres de navigation */}
      <div className="isolate h-[34dvh] min-h-56 overflow-hidden rounded-lg border border-line bg-surface-raised lg:h-[50vh]">
        <CarteMusees museums={shown} origin={origin} selectedId={selectedId} onSelect={selectFromMap} />
      </div>

      <p className="typo-body-sm font-semibold text-ink-muted" aria-live="polite">{countLabel(shown.length, origin, radius)}</p>

      {origin && shown.length === 0 && radius < RADII_KM.at(-1) && (
        <button type="button" onClick={() => setRadius(RADII_KM.at(-1))} className={`${CHIP} self-start`}>
          Chercher à {RADII_KM.at(-1)} km
        </button>
      )}

      <ul ref={listRef} className="flex flex-col gap-3">
        {shown.map(museum => (
          <li key={museum.id} data-museum={museum.id}>
            <MuseumCard
              museum={museum}
              origin={origin}
              selected={museum.id === selectedId}
              onShowOnMap={() => setSelectedId(museum.id)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** « 3 musées à moins de 100 km de Toulouse », « 42 musées en France ». */
function countLabel(count, origin, radius) {
  const museums = `${count} musée${count > 1 ? 's' : ''}`;
  if (!origin) return `${museums} d’aviation en France`;
  if (count === 0) return `Aucun musée à moins de ${radius} km de ${origin.label}`;
  return `${museums} à moins de ${radius} km de ${origin.label}`;
}

// ─── « Où vas-tu ? » ─────────────────────────────────────────────────────────

function CitySearch({ origin, onChoose, onNearMe, onClear }) {
  const [text, setText] = useState('');
  const [places, setPlaces] = useState([]);
  const [error, setError] = useState(null);

  // Suggestions de villes, 300 ms après la dernière lettre tapée
  useEffect(() => {
    const query = text.trim();
    if (query.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/lieux?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        const body = await response.json();
        setPlaces(body.places ?? []);
        setError(body.error ?? null);
      } catch (err) {
        if (err.name !== 'AbortError') setError('La recherche de ville ne répond pas. Réessaie dans un instant.');
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [text]);

  function choose(place) {
    onChoose(place);
    setText('');
    setPlaces([]);
  }

  const showPlaces = text.trim().length >= 3 && places.length > 0;

  return (
    <div className="relative z-10 flex flex-col gap-2">
      <div className="flex items-center gap-2 rounded-full border border-line bg-surface-raised py-1.5 pr-1.5 pl-4 shadow-tab">
        <SearchIcon className="h-5 w-5 shrink-0 text-ink" />
        <label className="flex min-w-0 flex-1 flex-col">
          <span className="typo-data text-ink-muted uppercase">Où vas-tu ?</span>
          <input
            type="search"
            value={text}
            onChange={event => setText(event.target.value)}
            placeholder={origin ? (origin.kind === 'me' ? 'Autour de toi' : origin.label) : 'Une ville de France'}
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 bg-transparent text-[15px] font-semibold text-ink outline-none placeholder:text-ink"
          />
        </label>
        <button type="button" onClick={onNearMe} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-brand-blue-soft px-3 text-[13px] font-bold text-brand-blue">
          <LocateIcon className="h-4 w-4" />
          Près de moi
        </button>
      </div>

      {showPlaces && (
        <ul className="flex flex-col rounded-lg border border-line bg-surface-raised p-1.5" aria-label="Villes trouvées">
          {places.map(place => (
            <li key={`${place.name}-${place.lat}-${place.lon}`}>
              <button type="button" onClick={() => choose(place)} className="flex min-h-11 w-full items-center gap-2.5 rounded-sm px-2.5 text-left active:bg-brand-blue-soft">
                <MapPinIcon className="h-4.5 w-4.5 shrink-0 text-brand-blue" />
                <span className="typo-body font-semibold text-ink">{place.name}</span>
                <span className="typo-body-sm truncate text-ink-muted">{place.context.split(', ').slice(1).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="typo-body-sm text-ink-muted" role="status">{error}</p>}

      {origin && (
        <button type="button" onClick={onClear} className="flex min-h-11 items-center self-start text-sm font-semibold text-brand-blue">
          Voir tous les musées de France
        </button>
      )}
    </div>
  );
}

// ─── Carte d'un musée ────────────────────────────────────────────────────────

function MuseumCard({ museum, origin, selected, onShowOnMap }) {
  const place = [museum.city, museum.department && `(${museum.department})`].filter(Boolean).join(' ');
  const distance = museum.distanceKm != null
    ? `À ${formatKm(museum.distanceKm)}${origin?.kind === 'city' ? ` de ${origin.label}` : ''}`
    : null;
  const link = museum.url ?? museum.wikipedia_url;

  return (
    <article className={`overflow-hidden rounded-lg border bg-surface-raised ${selected ? 'border-brand-blue' : 'border-line'}`}>
      {museum.image_url ? (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element -- photo Wikimedia Commons, comme les fiches avion */}
          <img src={museum.image_url} alt="" loading="lazy" className="h-36 w-full object-cover" />
          <figcaption className="typo-credit px-4 pt-1.5 text-ink-muted">
            Photo : {museum.image_author ?? 'auteur inconnu'}
            {museum.image_license && (
              <>
                {' · '}
                {museum.image_license_url
                  ? <a href={museum.image_license_url} target="_blank" rel="noopener noreferrer" className="underline">{museum.image_license}</a>
                  : museum.image_license}
              </>
            )}
            {museum.image_source_url && (
              <>
                {' · '}
                <a href={museum.image_source_url} target="_blank" rel="noopener noreferrer" className="underline">Wikimedia Commons</a>
              </>
            )}
          </figcaption>
        </figure>
      ) : (
        <div aria-hidden="true" className="flex h-20 items-center justify-center bg-linear-to-b from-brand-blue to-brand-blue-soft text-on-brand">
          <LandmarkIcon className="h-8 w-8" strokeWidth={1.5} />
        </div>
      )}

      <div className="flex flex-col gap-1 p-4 pt-3">
        <h2 className="typo-item-title text-ink">{museum.name}</h2>
        {place && (
          <p className="typo-body-sm flex items-center gap-1 text-ink-muted">
            <MapPinIcon className="h-3.5 w-3.5" />
            {place}
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-2">
          {distance && (
            <button type="button" onClick={onShowOnMap} className="flex min-h-11 items-center rounded-full bg-surface px-3.5 text-[13px] font-semibold text-ink">
              {distance}
              <span className="sr-only"> : voir sur la carte</span>
            </button>
          )}
          <a href={directionsUrl(museum)} target="_blank" rel="noopener noreferrer" className={CHIP}>
            <NavigationIcon className="h-3.5 w-3.5" />
            Itinéraire
            <span className="sr-only"> vers {museum.name} (nouvel onglet)</span>
          </a>
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className={CHIP}>
              {museum.url ? 'Site officiel' : 'Wikipédia'}
              <ExternalLinkIcon className="h-3.5 w-3.5" />
              <span className="sr-only"> : {museum.name} (nouvel onglet)</span>
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

/** Table vide ou pas encore créée (migration 015, import des musées). */
function NoMuseums() {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-line bg-surface-raised p-4">
      <h2 className="typo-title-md text-ink">Les musées arrivent bientôt</h2>
      <p className="typo-body text-ink-muted">
        L’équipe relit la liste des musées d’aviation de France. Reviens bientôt !
      </p>
    </div>
  );
}
