'use client';

/**
 * app/ciel/CielClient.js — position, carte et rafraîchissement de l'écran /ciel
 *
 * 1. Position : demandée au navigateur à l'ouverture de l'écran, gardée
 *    seulement en mémoire de la page (jamais enregistrée) et envoyée
 *    uniquement à notre route /api/ciel. Refusée ou indisponible → on
 *    propose de centrer la carte sur Bordeaux-Mérignac.
 * 2. Avions : /api/ciel toutes les 30 s tant que l'écran est visible ;
 *    en pause quand l'onglet est caché, rechargés en revenant si besoin.
 * 3. « Mis à jour il y a X s » : âge des données d'adsb.lol (champ now).
 * 4. Erreur (adsb.lol en panne, quota, réseau) : message clair ; la carte
 *    garde les derniers avions connus, jamais d'écran blanc.
 * 5. Musées d'aviation (prop museums, lib/musees.js) : épingles sur la même
 *    carte, avec leur distance ; deux boutons « Avions » et « Musées »
 *    affichent ou cachent chaque calque. La distance est calculée ici, la
 *    position ne part pas sur nos serveurs pour ça.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import RarityTag from '@/components/RarityTag';
import { CircleAlertIcon, ExternalLinkIcon, LandmarkIcon, MapPinIcon, NavigationIcon, PlaneIcon } from '@/components/icons';
import { distanceKm, formatKm } from '@/lib/distance';
import { loginUrl } from '@/lib/redirection';

// Leaflet a besoin de window : carte chargée dans le navigateur seulement
const CarteCiel = dynamic(() => import('./CarteCiel'), {
  ssr: false,
  loading: () => <MapMessage>Chargement de la carte…</MapMessage>,
});

const MERIGNAC = { lat: 44.8283, lon: -0.7156 };
const REFRESH_MS = 30_000;

const numberFr = new Intl.NumberFormat('fr-FR');

// Styles des boutons (charte : bleu = action principale)
const PRIMARY_BUTTON =
  'typo-label flex h-13.5 w-full items-center justify-center gap-2 rounded-md bg-brand-blue px-5 text-on-brand active:bg-brand-blue-strong btn-3d btn-shine';
const TEXT_BUTTON = 'flex min-h-11 items-center justify-center text-sm font-semibold text-brand-blue';

export default function CielClient({ museums = [] }) {
  // 'asking' | 'denied' | 'unavailable' | 'ok'
  const [geoStatus, setGeoStatus] = useState('asking');
  const [position, setPosition] = useState(null); // { lat, lon, merignac }
  const [flights, setFlights] = useState(null);   // réponse de /api/ciel
  const [error, setError] = useState(null);       // { message, status }
  const [selectedHex, setSelectedHex] = useState(null);
  const [retryKey, setRetryKey] = useState(0);    // « Réessayer »
  const [tick, setTick] = useState(() => Date.now());
  const [showPlanes, setShowPlanes] = useState(true);
  const [showMuseums, setShowMuseums] = useState(true);
  const [selectedMuseumId, setSelectedMuseumId] = useState(null);
  const lastLoadRef = useRef(0);

  // ── 1. Position, demandée à l'ouverture ────────────────────────────────────
  function locate() {
    askPosition(setPosition, setGeoStatus);
  }

  useEffect(() => {
    // Demande différée d'un tour : l'écran s'affiche d'abord
    const timer = setTimeout(() => askPosition(setPosition, setGeoStatus), 0);
    return () => clearTimeout(timer);
  }, []);

  function centerOnMerignac() {
    setPosition({ ...MERIGNAC, merignac: true });
  }

  // ── 2. Avions, toutes les 30 s quand l'écran est visible ───────────────────
  useEffect(() => {
    if (!position) return;
    let timer = null;
    let controller = null;
    let stopped = false;

    function schedule(delay) {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === 'visible') timer = setTimeout(load, delay);
    }

    async function load() {
      controller?.abort();
      controller = new AbortController();
      lastLoadRef.current = Date.now();
      let next = REFRESH_MS;

      try {
        const params = new URLSearchParams({ lat: position.lat.toFixed(4), lon: position.lon.toFixed(4) });
        const response = await fetch(`/api/ciel?${params}`, { signal: controller.signal, cache: 'no-store' });
        const body = await response.json().catch(() => null);

        if (response.ok && body) {
          setFlights(body);
          setError(null);
        } else {
          setError({
            status: response.status,
            message: body?.error ?? 'Impossible de charger les avions en vol pour le moment.',
          });
          if (response.status === 401) return; // session expirée : on arrête
          // Quota atteint : on attend la fin de la pause demandée
          if (response.status === 429 && body?.retryAfter) next = Math.max(REFRESH_MS, body.retryAfter * 1000);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError({ status: 0, message: 'Connexion impossible. Vérifie ton réseau, la carte réessaiera toute seule.' });
      }
      schedule(next);
    }

    // Onglet caché : pause. Visible de nouveau : rechargement si besoin.
    function onVisibilityChange() {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastLoadRef.current;
        if (elapsed >= REFRESH_MS) load();
        else schedule(REFRESH_MS - elapsed);
      } else {
        clearTimeout(timer);
        controller?.abort();
      }
    }

    load();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [position, retryKey]);

  // ── 3. Horloge pour « Mis à jour il y a X s » ──────────────────────────────
  useEffect(() => {
    if (!flights) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [flights]);

  // Musées avec leur distance (useMemo : la carte ne les redessine pas à chaque seconde)
  const museumsWithDistance = useMemo(
    () => (position ? museums.map(museum => ({ ...museum, distanceKm: distanceKm(position, museum) })) : []),
    [museums, position],
  );

  // Un seul élément sélectionné à la fois : un avion ou un musée
  function selectPlane(hex) {
    setSelectedHex(hex);
    setSelectedMuseumId(null);
  }
  function selectMuseum(id) {
    setSelectedMuseumId(id);
    setSelectedHex(null);
  }

  // ── Affichage ──────────────────────────────────────────────────────────────
  if (!position) {
    return <LocationStep status={geoStatus} onRetry={locate} onMerignac={centerOnMerignac} />;
  }

  const aircraft = flights?.aircraft ?? [];
  const selected = showPlanes ? aircraft.find(plane => plane.hex === selectedHex) ?? null : null;
  const selectedMuseum = showMuseums ? museumsWithDistance.find(museum => museum.id === selectedMuseumId) ?? null : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Centre de la carte et accès à la vraie position */}
      {position.merignac && (
        <p className="typo-body-sm flex flex-wrap items-center gap-x-2 text-ink-muted">
          <MapPinIcon className="h-4 w-4" />
          Carte centrée sur Bordeaux-Mérignac.
          {geoStatus === 'asking' ? (
            <span>Localisation en cours…</span>
          ) : (
            <button type="button" onClick={locate} className={TEXT_BUTTON}>
              {geoStatus === 'denied' ? 'Localisation refusée · Réessayer' : 'Utiliser ma position'}
            </button>
          )}
        </p>
      )}

      {/* Calques de la carte : avions en vol, musées d'aviation */}
      {museums.length > 0 && (
        <div role="group" aria-label="Afficher sur la carte" className="flex gap-2">
          <LayerToggle active={showPlanes} onClick={() => setShowPlanes(on => !on)} icon={PlaneIcon} label="Avions" />
          <LayerToggle active={showMuseums} onClick={() => setShowMuseums(on => !on)} icon={LandmarkIcon} label="Musées" />
        </div>
      )}

      <StatusLine flights={flights} count={aircraft.length} tick={tick} />

      {error && (
        <ErrorBanner error={error} hasData={Boolean(flights)} onRetry={() => setRetryKey(key => key + 1)} />
      )}

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[1fr_320px] lg:items-start lg:gap-4">
        {/* isolate : les calques de Leaflet restent sous les barres de navigation */}
        <div className="isolate h-[52dvh] min-h-80 overflow-hidden rounded-lg border border-line bg-surface-raised lg:h-[70vh]">
          <CarteCiel
            center={position}
            radiusKm={flights?.radiusKm ?? 50}
            aircraft={aircraft}
            selectedHex={selectedHex}
            onSelect={selectPlane}
            label={typeLabel}
            showPlanes={showPlanes}
            museums={showMuseums ? museumsWithDistance : []}
            selectedMuseumId={selectedMuseumId}
            onSelectMuseum={selectMuseum}
          />
        </div>

        {selectedMuseum
          ? <MuseumPanel museum={selectedMuseum} onClose={() => setSelectedMuseumId(null)} />
          : <AircraftPanel plane={selected} onClose={() => setSelectedHex(null)} />}
      </div>
    </div>
  );
}

// ─── Position du navigateur ──────────────────────────────────────────────────

/**
 * Demande la position au navigateur. Elle reste dans l'état de la page
 * (setPosition) : jamais enregistrée, envoyée seulement à /api/ciel.
 */
function askPosition(setPosition, setGeoStatus) {
  if (!('geolocation' in navigator)) {
    setGeoStatus('unavailable');
    return;
  }
  setGeoStatus('asking');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      setPosition({ lat: coords.latitude, lon: coords.longitude, merignac: false });
      setGeoStatus('ok');
    },
    err => setGeoStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
    // Précision normale (pas de GPS fin) : 50 km de rayon suffisent
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 }
  );
}

// ─── Nom du type affiché ─────────────────────────────────────────────────────

/**
 * Type d'un avion : nom du catalogue s'il correspond au modèle exact ; pour
 * un avion de la même famille, le vrai type (« Airbus A319 ») ; sinon la
 * description ou le code OACI d'adsb.lol.
 */
function typeLabel(plane) {
  const fiche = plane.catalogue;
  if (fiche?.match === 'family') return fiche.typeName ?? plane.description ?? `Type ${plane.icaoType}`;
  if (fiche) return fiche.name;
  if (plane.description) return plane.description;
  return plane.icaoType ? `Type ${plane.icaoType}` : 'Type inconnu';
}

// ─── Étape « position » ──────────────────────────────────────────────────────

function LocationStep({ status, onRetry, onMerignac }) {
  if (status === 'asking') {
    return (
      <MapMessage>
        <MapPinIcon className="h-8 w-8 text-brand-blue" />
        <span className="typo-body text-ink">Autorise la localisation pour voir les avions autour de toi.</span>
        <span className="typo-body-sm text-ink-muted">Ta position n’est jamais enregistrée.</span>
        <button type="button" onClick={onMerignac} className={TEXT_BUTTON}>
          Centrer plutôt sur Bordeaux-Mérignac
        </button>
      </MapMessage>
    );
  }

  return (
    <MapMessage>
      <MapPinIcon className="h-8 w-8 text-brand-blue" />
      <span className="typo-title-md text-ink">
        {status === 'denied' ? 'Localisation refusée' : 'Position introuvable'}
      </span>
      <span className="typo-body text-ink-muted">
        {status === 'denied'
          ? 'Sans ta position, on peut te montrer le ciel autour de Bordeaux-Mérignac.'
          : 'Ton appareil n’a pas pu donner ta position. Tu peux regarder le ciel autour de Bordeaux-Mérignac.'}
      </span>
      <button type="button" onClick={onMerignac} className={PRIMARY_BUTTON}>
        Centrer sur Bordeaux-Mérignac
      </button>
      <button type="button" onClick={onRetry} className={TEXT_BUTTON}>
        Réessayer la localisation
      </button>
    </MapMessage>
  );
}

/** Encadré à la place de la carte (chargement, position). */
function MapMessage({ children }) {
  return (
    <div className="flex min-h-80 flex-col items-center justify-center gap-3 rounded-lg border border-line bg-surface-raised p-6 text-center">
      {children}
    </div>
  );
}

// ─── Fraîcheur des données ───────────────────────────────────────────────────

function StatusLine({ flights, count, tick }) {
  if (!flights) {
    return <p className="typo-data text-ink-muted" aria-live="polite">Recherche des avions en vol…</p>;
  }

  const ageS = Math.max(0, Math.round((tick - flights.now) / 1000));
  const age = ageS < 60 ? `${ageS} s` : `${Math.floor(ageS / 60)} min`;

  return (
    <p className="typo-data flex items-center justify-between gap-3 text-ink-muted">
      <span>{count === 0 ? 'Aucun avion repéré' : `${count} avion${count > 1 ? 's' : ''} repéré${count > 1 ? 's' : ''}`}</span>
      <span>Mis à jour il y a {age}</span>
    </p>
  );
}

function ErrorBanner({ error, hasData, onRetry }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-sm border border-line bg-surface-raised p-3.5">
      <CircleAlertIcon className="mt-0.5 h-5 w-5 text-danger" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="typo-body-sm text-ink">{error.message}</p>
        {hasData && <p className="typo-body-sm text-ink-muted">La carte montre les derniers avions connus.</p>}
        {error.status === 401 ? (
          <Link href={loginUrl('/ciel')} className={`${TEXT_BUTTON} justify-start`}>Se reconnecter</Link>
        ) : (
          <button type="button" onClick={onRetry} className={`${TEXT_BUTTON} justify-start`}>Réessayer</button>
        )}
      </div>
    </div>
  );
}

// ─── Avion sélectionné ───────────────────────────────────────────────────────

function AircraftPanel({ plane, onClose }) {
  if (!plane) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface-raised p-4">
        <p className="typo-body text-ink">Touche un avion pour voir son type, son altitude et sa vitesse.</p>
        <p className="typo-body-sm flex items-center gap-2 text-ink-muted">
          <PlaneIcon className="h-4.5 w-4.5 text-brand-blue" /> dans notre catalogue
        </p>
        <p className="typo-body-sm flex items-center gap-2 text-ink-muted">
          <PlaneIcon className="h-4.5 w-4.5 text-ink-muted" /> pas encore dans le catalogue
        </p>
      </div>
    );
  }

  const fiche = plane.catalogue;
  const stats = [
    { label: 'Altitude', value: plane.onGround ? 'Au sol' : plane.altitudeM != null ? `${numberFr.format(plane.altitudeM)} m` : 'Inconnue' },
    { label: 'Vitesse',  value: plane.speedKmh != null ? `${numberFr.format(plane.speedKmh)} km/h` : 'Inconnue' },
  ];

  return (
    <section aria-live="polite" className="flex flex-col gap-3.5 rounded-lg border border-line bg-surface-raised p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          {fiche?.rarity && (
            <div>
              <RarityTag rarity={fiche.rarity} />
            </div>
          )}
          <h2 className="typo-title-md text-ink">{typeLabel(plane)}</h2>
          <p className="typo-data text-ink-muted">
            {[plane.callsign && `Vol ${plane.callsign}`, plane.icaoType && `Code ${plane.icaoType}`].filter(Boolean).join(' · ') || 'Indicatif inconnu'}
          </p>
        </div>
        <button type="button" onClick={onClose} className="-mr-2 -mt-1 min-h-11 px-2 text-sm font-semibold text-brand-blue">
          Fermer
        </button>
      </div>

      <dl className="grid grid-cols-2 gap-2.5">
        {stats.map(stat => (
          <div key={stat.label} className="flex flex-col gap-1 rounded-md border border-line bg-surface px-3.5 py-3">
            <dt className="typo-data text-ink-muted">{stat.label}</dt>
            <dd className="typo-stat text-ink">{stat.value}</dd>
          </div>
        ))}
      </dl>

      {fiche ? (
        <Link href={`/avions/${encodeURIComponent(fiche.id)}`} className={`${TEXT_BUTTON} justify-start`}>
          {fiche.match === 'family' ? `Voir la fiche ${fiche.name} (même famille)` : 'Voir la fiche'}
        </Link>
      ) : (
        <p className="typo-body-sm text-ink-muted">Ce type n’est pas encore relié à notre catalogue.</p>
      )}
    </section>
  );
}

// ─── Calques et musée sélectionné ────────────────────────────────────────────

/** Bouton « Avions » / « Musées » : affiche ou cache un calque de la carte. */
function LayerToggle({ active, onClick, icon: Icon, label }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className="flex min-h-11 items-center">
      <span className={`gloss flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm leading-4.5
                        ${active ? 'border-brand-blue bg-brand-blue font-semibold text-on-brand' : 'border-line bg-surface-raised font-medium text-ink'}`}>
        <Icon className="h-4 w-4" />
        {label}
      </span>
    </button>
  );
}

/** Encadré d'un musée touché sur la carte : nom, distance, itinéraire, site. */
function MuseumPanel({ museum, onClose }) {
  const place = [museum.city, museum.department && `(${museum.department})`].filter(Boolean).join(' ');
  const link = museum.url ?? museum.wikipedia_url;
  const chip = 'gloss flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-raised px-3.5 text-[13px] font-semibold text-brand-blue';

  return (
    <section aria-live="polite" className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          {museum.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- photo Wikimedia Commons (crédit dans l'onglet Musées)
            <img src={museum.image_url} alt="" className="h-16 w-16 shrink-0 rounded-sm object-cover" />
          ) : (
            <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-sm bg-brand-blue-soft text-brand-blue">
              <LandmarkIcon className="h-7 w-7" />
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <p className="typo-data text-ink-muted">Musée · à {formatKm(museum.distanceKm)}</p>
            <h2 className="typo-title-md text-ink">{museum.name}</h2>
            {place && <p className="typo-body-sm text-ink-muted">{place}</p>}
          </div>
        </div>
        <button type="button" onClick={onClose} className="-mr-2 -mt-1 min-h-11 px-2 text-sm font-semibold text-brand-blue">
          Fermer
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${museum.lat},${museum.lon}`} target="_blank" rel="noopener noreferrer" className={chip}>
          <NavigationIcon className="h-3.5 w-3.5" />
          Itinéraire
          <span className="sr-only"> vers {museum.name} (nouvel onglet)</span>
        </a>
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className={chip}>
            {museum.url ? 'Site officiel' : 'Wikipédia'}
            <ExternalLinkIcon className="h-3.5 w-3.5" />
            <span className="sr-only"> : {museum.name} (nouvel onglet)</span>
          </a>
        )}
        <Link href="/calendrier?onglet=musees" className={chip}>Tous les musées</Link>
      </div>
    </section>
  );
}
