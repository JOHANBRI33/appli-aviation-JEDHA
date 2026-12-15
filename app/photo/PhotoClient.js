'use client';

/**
 * app/photo/PhotoClient.js — Client Component
 *
 * Parcours « Scanner un avion » (Figma « Écrans MVP », écrans 03 à 05).
 * Étapes (variable `step`) :
 *   1. 'idle'    : choix entre appareil photo et galerie (fond ciel) ; sur
 *                  ordinateur, zone où glisser les photos d'un appareil photo.
 *                  La galerie accepte plusieurs photos du même avion (10 au plus).
 *   1b. 'choosing' : plusieurs photos → miniatures, badge « La plus nette »
 *                  (netteté seule, lib/qualite-photo.js) et indices ; la plus
 *                  nette est proposée, l'utilisateur peut en toucher une autre.
 *                  Appareil photo : appareil photo intégré en rafale
 *                  (CameraBurst.js : un appui = une photo, doigt maintenu =
 *                  rafale, 10 au plus, sans « Reprendre / Utiliser » entre
 *                  deux photos), puis « Terminer » arrive ici ; « Une autre
 *                  photo » le rouvre pour compléter la série. S'il ne s'ouvre
 *                  pas : appareil photo du téléphone, une photo à la fois.
 *                  Une seule photo de la galerie passe directement à 2.
 *   1c. 'locating' : photo qui vient d'être prise (appareil photo, moins de
 *                  10 min) et position jamais demandée → « Utiliser ta
 *                  position ? » (pour reconnaître les avions qui passent
 *                  au-dessus de toi). Refus ou erreur : analyse sans croisement.
 *                  Une photo de la galerie n'utilise jamais la position.
 *   2. 'loading' : écran 03 « Analyse en cours… » — la photo choisie est
 *                  réduite à 1600 px puis envoyée à /api/identifier (une
 *                  série = une seule analyse) ; bouton Annuler
 *   3. 'result'  : - 1er candidat ≥ 70 (sur 100) et niveau plus précis que
 *                    la catégorie → un seul modèle, avec ses indices
 *                  - sinon → « Je ne suis pas sûr » et les candidats avec
 *                    leur pourcentage (lib/niveaux-identification.js)
 *                  - toujours la ligne du niveau atteint (« Famille
 *                    identifiée : Airbus A320 »)
 *                  - « Ce n'est pas ça » : choisir un autre candidat, ou
 *                    chercher l'avion dans le catalogue (prop catalogue).
 *                    Seul un avion proposé par Gemini rapporte des points
 *                    (lib/points.js) ; un avion trouvé par la recherche
 *                    entre au Hangar avec 0 point.
 *                  - « Mes photos » : photos gardées (1 à 3, réduites à
 *                    1024 px) et couverture ; les autres ne sont jamais envoyées
 *   4. 'error'   : message d'erreur et bouton pour réessayer
 *   5. 'quota'   : un visiteur a atteint la limite d'analyses (lib/quota.js)
 *                  → « Crée un compte pour continuer à identifier des avions »
 *
 *   6. 'resume-failed' : retour de l'inscription ou de la connexion sans
 *                  résultat gardé (localStorage indisponible, autre
 *                  navigateur, plus de 24 h) → « Reprends la photo »
 *
 * Sur l'écran du résultat :
 *   - compte : « Ajouter à mon Hangar » envoie la photo et crée la capture
 *     (lib/enregistrer-capture.js), puis affiche les points gagnés ;
 *   - visiteur : « Crée ton compte pour garder cet avion » (ou « J'ai déjà un
 *     compte ») garde le résultat (reprise.js), puis, au retour, l'avion est
 *     ajouté au Hangar sans rien retoucher.
 * Un avion du catalogue, ou une fiche lue sur Wikidata (« Q… »), peut
 * rejoindre le Hangar : la fiche Wikidata est d'abord ajoutée au catalogue
 * par le serveur (app/photo/actions.js, addWikidataAircraft), avec les
 * points si Gemini l'avait proposée. Sans fiche, pas d'ajout possible.
 *
 * Props :
 *   openCamera {boolean} true depuis le gros bouton Scanner (/photo?camera=1) :
 *                        l'appareil photo intégré s'ouvre directement
 *   resume   {boolean}  true au retour de /inscription ou /connexion
 *                       (?reprise=1) : on réaffiche le résultat gardé
 *   loggedIn {boolean}  false pour un visiteur sans compte
 *   catalogue {object[]} avions du catalogue (id, name, manufacturer, category, rarity)
 */

import { useState, useRef, useEffect, useEffectEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import imageCompression from 'browser-image-compression';
import SkyBackground from '@/components/SkyBackground';
import BackButton from '@/components/BackButton';
import RarityTag from '@/components/RarityTag';
import { MapPinIcon } from '@/components/icons';
import { NEW_PHOTO_EVENT } from '@/components/TopNav';
import { pointsForRarity } from '@/lib/points';
import ShinyBadge from '@/components/ShinyBadge';
import CountUp from '@/components/CountUp';
import Confetti from '@/components/Confetti';
import { loginUrl } from '@/lib/redirection';
import { MAX_PHOTOS_PER_CAPTURE, newAttemptId, saveSeenCapture } from '@/lib/enregistrer-capture';
import { analysePhoto, sharpestIndex, sharpestKeys } from '@/lib/qualite-photo';
import CameraBurst from './CameraBurst';
import CopiloteChat from '@/components/CopiloteChat';
import {
  candidateKey, isCatalogueId, isConfident, levelText, proposedCatalogueIds,
} from '@/lib/niveaux-identification';
import { normalizeText } from '@/lib/texte';
import { dropExpiredPending, savePending, takePending } from './reprise';
import { addWikidataAircraft } from './actions';

// Retour sur /photo après l'inscription ou la connexion d'un visiteur
const RESUME_PATH = '/photo?reprise=1';
const SIGN_UP_TO_KEEP = `/inscription?suivant=${encodeURIComponent(RESUME_PATH)}`;

// Recherche dans le catalogue : à partir de 2 lettres, 6 résultats au plus
const SEARCH_MIN_LENGTH = 2;
const SEARCH_MAX_RESULTS = 6;

// Position pour le croisement avec le ciel en direct (lib/croisement-ciel.js) :
// seulement pour une photo prise à l'instant, arrondie à 0,01° (~1 km) avant
// de quitter le navigateur, jamais enregistrée.
const FRESH_PHOTO_MS = 10 * 60 * 1000;   // photo de moins de 10 min
const POSITION_TIMEOUT_MS = 5_000;       // délai donné au GPS
const POSITION_MAX_WAIT_MS = 20_000;     // fenêtre du navigateur ignorée : on continue sans
const POSITION_STEP_DEG = 0.01;

/** Photo qui vient d'être prise avec l'appareil photo (sa position actuelle a un sens). */
function canUsePosition(item) {
  return item.fromCamera === true
    && typeof navigator !== 'undefined' && 'geolocation' in navigator
    && Date.now() - item.file.lastModified < FRESH_PHOTO_MS;
}

/** État de la permission : 'granted', 'denied' ou 'prompt' (inconnu = 'prompt'). */
async function geolocationState() {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch {
    return 'prompt';
  }
}

/** Position actuelle arrondie à ~1 km, ou null (refus, erreur, délai). Une seule lecture. */
function readRoundedPosition() {
  const round = value => Number((Math.round(value / POSITION_STEP_DEG) * POSITION_STEP_DEG).toFixed(2));
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), POSITION_MAX_WAIT_MS);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { clearTimeout(timer); resolve({ lat: round(coords.latitude), lon: round(coords.longitude) }); },
      () => { clearTimeout(timer); resolve(null); },
      { enableHighAccuracy: false, timeout: POSITION_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

/** « En vol à 4 km » ou « Au sol à 2 km ». */
function distanceText(vol) {
  return `${vol.au_sol ? 'Au sol' : 'En vol'} à ${vol.distance_km} km`;
}

/** « Probablement le vol AFR12AB (Air France, Airbus A320) ». */
function flightText(vol) {
  const details = [vol.compagnie, vol.type].filter(Boolean).join(', ');
  return vol.callsign
    ? `Probablement le vol ${vol.callsign}${details ? ` (${details})` : ''}`
    : `Probablement un ${vol.type}`;
}

// Délai maximum de l'analyse (Gemini peut réessayer côté serveur s'il est saturé)
const ANALYSE_TIMEOUT_MS = 45_000;

// Dernier lieu saisi, proposé pour la photo suivante (même meeting)
const LAST_PLACE_KEY = 'flight-hunter:dernier-lieu';

/** Dernier lieu saisi, ou '' (localStorage peut être bloqué : navigation privée…). */
function readLastPlace() {
  try {
    return localStorage.getItem(LAST_PLACE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeLastPlace(place) {
  try {
    if (place) localStorage.setItem(LAST_PLACE_KEY, place);
  } catch {
    // Pas grave : le champ sera simplement vide la prochaine fois
  }
}

// Réduction côté navigateur : 1600 px pour la photo envoyée à Gemini (plus
// de détails pour reconnaître le modèle), 1024 px pour les photos gardées
// dans le Hangar (Storage)
const GEMINI_COMPRESSION = {
  maxWidthOrHeight: 1600,
  useWebWorker: true,
  fileType: 'image/jpeg',
};
const STORAGE_COMPRESSION = {
  maxWidthOrHeight: 1024,
  useWebWorker: true,
  fileType: 'image/jpeg',
};

// Série : 10 photos au plus ; 5 gardées au plus (galerie, migration 012)
const MAX_SERIES = 10;
const MAX_KEPT = MAX_PHOTOS_PER_CAPTURE;

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

// Certains téléphones et galeries ne donnent pas le type du fichier
// (file.type vide, surtout pour le HEIC) : on le déduit alors de l'extension.
const TYPES_BY_EXTENSION = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', heic: 'image/heic', heif: 'image/heif',
};

/** Type de la photo (« image/jpeg »…), ou null si le format n'est pas accepté. */
function photoType(file) {
  const extension = file.name.split('.').pop().toLowerCase();
  const type = file.type || TYPES_BY_EXTENSION[extension] || '';
  return ACCEPTED_TYPES.includes(type) ? type : null;
}

/** Lit la réponse JSON du serveur, ou null si ce n'en est pas (page d'erreur HTML…). */
async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

// Libellés des catégories (colonne aircraft.category)
const CATEGORY_LABELS = {
  ligne:      'Ligne',
  militaire:  'Militaire',
  collection: 'Collection',
  autre:      'Autre',
};

// Boutons du Figma (composant « Bouton ») : 54 px de haut, rayon 14 px
const PRIMARY_BUTTON =
  'typo-label flex h-[54px] w-full items-center justify-center gap-2 rounded-md ' +
  'bg-brand-blue px-5 text-on-brand active:bg-brand-blue-strong btn-3d btn-shine';
const OUTLINE_BUTTON =
  'typo-label flex h-[54px] w-full items-center justify-center gap-2 rounded-md ' +
  'border-[1.5px] border-line bg-surface-raised px-5 text-ink btn-gloss-light';
const TEXT_LINK =
  'flex min-h-11 items-center justify-center text-sm font-semibold text-brand-blue';

// ─── Icônes Lucide (SVG copiés depuis lucide.dev, trait de 2 px) ─────────────

function Icon({ children, className = 'h-5 w-5', strokeWidth = 2 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

const CameraIcon = (props) => (
  <Icon {...props}>
    <path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z" />
    <circle cx="12" cy="13" r="3" />
  </Icon>
);
const ImageIcon = (props) => (
  <Icon {...props}>
    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </Icon>
);
const PlaneIcon = (props) => (
  <Icon {...props}>
    <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
  </Icon>
);
const CheckIcon = (props) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Icon>
);
const AlertIcon = (props) => (
  <Icon {...props}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </Icon>
);
const ChevronRightIcon = (props) => (
  <Icon {...props}>
    <path d="m9 18 6-6-6-6" />
  </Icon>
);
const ChevronLeftIcon = (props) => (
  <Icon {...props}>
    <path d="m15 18-6-6 6-6" />
  </Icon>
);
const StarIcon = ({ filled = false, ...props }) => (
  <Icon {...props}>
    <path
      fill={filled ? 'currentColor' : 'none'}
      d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"
    />
  </Icon>
);
const SearchIcon = (props) => (
  <Icon {...props}>
    <path d="m21 21-4.34-4.34" />
    <circle cx="11" cy="11" r="8" />
  </Icon>
);

/// ─── Écran principal ─────────────────────────────────────────────────────────

export default function PhotoClient({ resume = false, loggedIn = false, catalogue = [], openCamera = false }) {
  // 'idle' | 'choosing' | 'loading' | 'result' | 'error' | 'quota' | 'resuming' | 'resume-failed'
  const [step, setStep]         = useState(resume ? 'resuming' : 'idle');
  const [notice, setNotice]     = useState(null);   // message sur la série (photos ignorées…)

  // Série de photos du même avion : { key, file, quality }. key ne change
  // jamais (nom du fichier dans Storage : <attemptId>-<key>.jpg).
  const [series, setSeries]     = useState([]);
  const [sentKey, setSentKey]   = useState(null);   // photo envoyée à Gemini
  const [sentByUser, setSentByUser] = useState(false); // l'utilisateur a touché une autre miniature
  const [keptKeys, setKeptKeys] = useState([]);     // photos gardées (1 à 3)
  const [coverKey, setCoverKey] = useState(null);   // photo de couverture
  const [sentBlob, setSentBlob] = useState(null);   // photo réduite à 1600 px, gardée pour « Réessayer »
  const [preview, setPreview]   = useState(null);   // URL blob de la photo envoyée
  const [attemptId, setAttemptId] = useState(null); // fixé une fois par série (noms dans Storage)
  const [initialPlace, setInitialPlace] = useState(''); // lieu saisi avant une reconnexion
  const [resumeNotice, setResumeNotice] = useState(null); // reprise : photos perdues faute de place

  const [result, setResult]     = useState(null);   // réponse de /api/identifier
  const [chosenId, setChosenId] = useState(null);   // avion choisi par l'utilisateur (candidat ou recherche)
  const [correcting, setCorrecting] = useState(false); // « Ce n'est pas ça » ouvert
  const [error, setError]       = useState(null);
  const [canRetry, setCanRetry] = useState(true);   // false : réessayer ne servirait à rien (limite)
  const [autoSave, setAutoSave] = useState(false);  // retour d'un visiteur : ajout sans retoucher

  // Appareil photo intégré en rafale (CameraBurst) : null fermé, 'new' pour
  // une nouvelle série, 'append' pour compléter la série en cours
  // Gros bouton Scanner de l'accueil (/photo?camera=1) : l'appareil photo
  // intégré est ouvert dès le départ, sans passer par le choix appareil /
  // galerie (en un seul appui). S'il ne s'ouvre pas, CameraBurst propose
  // l'appareil photo du téléphone. En le fermant, on retrouve ce choix.
  const [cameraMode, setCameraMode] = useState(openCamera && !resume ? 'new' : null);

  // Deux champs fichier : l'un ouvre l'appareil photo du téléphone (secours
  // si l'appareil photo intégré ne s'ouvre pas), l'autre la galerie
  const cameraInputRef  = useRef(null);
  const galleryInputRef = useRef(null);
  // Permet d'annuler l'envoi en cours (bouton « Annuler » de l'analyse)
  const abortRef = useRef(null);
  // Prochaine clé de photo, et photos déjà réduites pour le Hangar (1024 px)
  const nextKeyRef = useRef(0);
  const storageBlobsRef = useRef(new Map());
  // Position envoyée avec la photo (arrondie), et réponse à « Utiliser ta position ? »
  const positionRef = useRef(null);
  const askPositionRef = useRef(null);
  const [skyChecked, setSkyChecked] = useState(false); // position obtenue : le ciel est consulté
  // Série et photo envoyée lues après l'analyse (fonction asynchrone) : les
  // scores de qualité ont pu arriver pendant l'attente
  const seriesRef = useRef(series);
  const sentKeyRef = useRef(sentKey);
  useEffect(() => {
    seriesRef.current = series;
    sentKeyRef.current = sentKey;
  });

  // Photo gardée par un visiteur qui n'est jamais revenu : effacée après 24 h
  useEffect(() => {
    if (!resume) dropExpiredPending();
  }, [resume]);

  // Retour de /inscription ou /connexion : on réaffiche le résultat gardé,
  // sans nouvelle analyse
  useEffect(() => {
    if (!resume) return;
    let cancelled = false;
    (async () => {
      const pending = await takePending();
      // L'adresse redevient /photo : un rechargement ne relance pas la reprise
      window.history.replaceState(null, '', '/photo');
      if (cancelled) return;
      // Résultat gardé avant cette version (sans candidats) : on reprend la photo
      if (!pending || !Array.isArray(pending.result?.candidats)) {
        setStep('resume-failed');
        return;
      }
      // Les photos gardées sont déjà réduites pour le Hangar
      const items = pending.photos.map(({ key, blob }) => ({ key, file: blob, quality: null }));
      for (const { key, blob } of pending.photos) storageBlobsRef.current.set(key, blob);
      nextKeyRef.current = Math.max(...items.map(item => item.key)) + 1;
      setSeries(items);
      items.forEach(scoreItem);
      setKeptKeys(items.map(item => item.key));
      setCoverKey(pending.coverKey);
      setSentKey(pending.coverKey);
      setPreview(URL.createObjectURL(pending.photos.find(p => p.key === pending.coverKey).blob));
      setAttemptId(pending.attemptId ?? newAttemptId());
      setResult(pending.result);
      if (pending.chosenByUser) setChosenId(pending.aircraftId);
      setInitialPlace(pending.place ?? '');
      setAutoSave(pending.autoSave);
      if (pending.partial) setResumeNotice('Il n’y avait pas assez de place pour garder toutes tes photos : seule ta photo de couverture a été conservée.');
      setStep('result');
    })();
    return () => { cancelled = true; };
  }, [resume]);

  /** Calcule la qualité d'une photo (lib/qualite-photo.js) et la range dans la série. */
  async function scoreItem(item) {
    const quality = await analysePhoto(item.file);
    setSeries(current => current.map(other => (other.key === item.key ? { ...other, quality } : other)));
  }

  /**
   * Ajoute des photos à la série (10 au plus) et lance leur analyse de
   * qualité. Renvoie les éléments ajoutés.
   */
  function addFiles(files, current, fromCamera = false) {
    const accepted = files.filter(photoType);
    const room = MAX_SERIES - current.length;
    const added = accepted.slice(0, Math.max(0, room)).map(file => ({ key: nextKeyRef.current++, file, fromCamera, quality: null }));

    const messages = [];
    if (accepted.length < files.length) messages.push('Certains fichiers ne sont pas des photos prises en charge : ils ont été ignorés.');
    if (accepted.length > room) messages.push(`${MAX_SERIES} photos au plus : les suivantes ont été ignorées.`);
    setNotice(messages.join(' ') || null);

    setSeries([...current, ...added]);
    added.forEach(scoreItem);
    return added;
  }

  /** Nouvelles photos choisies depuis l'écran d'accueil : une nouvelle série commence. */
  function startSeries(files, fromCamera = false) {
    resetResult();
    releaseSeries();
    setSentByUser(false);
    setAttemptId(newAttemptId());
    const added = addFiles(files, [], fromCamera);

    if (added.length === 0) {
      setError('Ce format de photo n’est pas pris en charge. Essaie avec une photo en JPEG.');
      setStep('error');
      return;
    }
    // Appareil photo : on passe toujours par l'écran de choix, pour prendre
    // d'autres photos du même avion (10 au plus) avant de lancer l'analyse.
    // Une seule photo de la galerie : analyse tout de suite, comme avant.
    if (added.length === 1 && !fromCamera) {
      setSentKey(added[0].key);
      identifyItem(added[0]);
      return;
    }
    setSentKey(added[0].key);
    setStep('choosing');
  }

  /** Photos ajoutées depuis l'écran de choix ou le résultat (même avion). */
  function appendFiles(files, fromCamera = false) {
    addFiles(files, series, fromCamera);
  }

  /** Efface le résultat de l'analyse précédente. */
  function resetResult() {
    setError(null);
    setCanRetry(true);
    setAutoSave(false);
    setResult(null);
    setChosenId(null);
    setCorrecting(false);
    setInitialPlace('');
    setResumeNotice(null);
  }

  /** Libère les miniatures et la photo envoyée de la série précédente. */
  function releaseSeries() {
    for (const item of series) if (item.quality?.thumbUrl) URL.revokeObjectURL(item.quality.thumbUrl);
    if (preview) URL.revokeObjectURL(preview);
    storageBlobsRef.current = new Map();
    setSeries([]);
    setPreview(null);
    setSentBlob(null);
    setKeptKeys([]);
    setCoverKey(null);
    setSentKey(null);
  }

  /**
   * Réduit la photo choisie à 1600 px et l'envoie à Gemini. Une série = une
   * seule photo envoyée = une seule analyse dans le quota (lib/quota.js).
   */
  async function identifyItem(item) {
    resetResult();
    const controller = new AbortController();
    abortRef.current = controller;

    // Position : au moment de l'envoi, une seule fois, jamais en continu
    positionRef.current = null;
    setSkyChecked(false);
    if (canUsePosition(item)) {
      positionRef.current = await askPosition();
      if (controller.signal.aborted) return; // annulé pendant la demande
      setSkyChecked(positionRef.current !== null);
    }
    setStep('loading');

    // Réduction : elle échoue quand le navigateur ne sait pas lire la photo
    // (HEIC hors Safari, par exemple) : ce n'est pas un problème de
    // connexion, on le dit clairement.
    let compressed;
    try {
      compressed = await imageCompression(item.file, GEMINI_COMPRESSION);
    } catch (err) {
      console.warn('Réduction de la photo impossible :', err);
      if (controller.signal.aborted) return;
      setError('Ton navigateur n’arrive pas à lire cette photo (souvent un HEIC d’iPhone). Essaie avec une photo en JPEG.');
      setStep('error');
      return;
    }
    if (controller.signal.aborted) return; // annulé pendant la réduction

    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(compressed));
    setSentBlob(compressed);
    await identify(compressed, controller);
  }

  /**
   * Position arrondie, ou null. Permission jamais demandée : on explique
   * d'abord pourquoi (« Utiliser ta position ? ») ; refusée : on n'insiste pas.
   */
  async function askPosition() {
    const state = await geolocationState();
    if (state === 'denied') return null;
    if (state !== 'granted') {
      const accepted = await new Promise(resolve => {
        askPositionRef.current = resolve;
        setStep('locating');
      });
      askPositionRef.current = null;
      if (!accepted) return null;
    }
    setSkyChecked(true);
    setStep('loading');
    return readRoundedPosition();
  }

  /** Envoie la photo réduite à /api/identifier, avec un délai maximum. */
  async function identify(compressed, controller = new AbortController()) {
    abortRef.current = controller;
    setError(null);
    setStep('loading');

    // Délai dépassé (réseau faible) : on coupe l'envoi et on propose Réessayer
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, ANALYSE_TIMEOUT_MS);

    try {
      let response;
      try {
        const formData = new FormData();
        formData.append('image', compressed, 'photo.jpg');
        // Position arrondie (~1 km), seulement pour une photo prise à l'instant
        if (positionRef.current) {
          formData.append('lat', String(positionRef.current.lat));
          formData.append('lon', String(positionRef.current.lon));
        }
        response = await fetch('/api/identifier', {
          method: 'POST',
          body: formData,
          signal: controller.signal,
        });
      } catch (err) {
        if (err.name === 'AbortError' && !timedOut) return; // l'utilisateur a annulé
        setError(timedOut
          ? 'L’analyse prend trop de temps : le réseau est sans doute faible. Réessaie.'
          : 'Impossible de joindre le serveur. Vérifie ta connexion et réessaie.');
        setStep('error');
        return;
      }

      // Lecture de la réponse : une erreur peut arriver sous forme de page
      // HTML (photo trop lourde refusée par l'hébergeur, panne…), pas en JSON
      const data = await readJson(response);
      if (controller.signal.aborted && !timedOut) return;

      // Session expirée ou absente : connexion, puis retour sur le Scanner
      if (data?.code === 'connexion') {
        router.push(loginUrl('/photo'));
        return;
      }

      // Limite d'analyses atteinte (lib/quota.js)
      if (data?.code === 'quota-visiteur') {
        setStep('quota');
        return;
      }
      if (data?.code === 'quota-compte') setCanRetry(false);

      if (!response.ok || !data) {
        setError(data?.error ?? `L’analyse a échoué (erreur ${response.status}). Réessaie dans un instant.`);
        setStep('error');
        return;
      }

      // Photos gardées par défaut : les plus nettes (3 au plus, voir
      // sharpestKeys), la plus nette en couverture ; sinon la photo envoyée,
      // si les scores ne sont pas encore prêts. L'utilisateur peut changer.
      const current = seriesRef.current;
      const keys = sharpestKeys(current, MAX_KEPT);
      const defaultKeys = keys.length > 0 ? keys : [sentKeyRef.current];
      setKeptKeys(defaultKeys);
      setCoverKey(defaultKeys[0]);
      setResult(data);
      setStep('result');
    } finally {
      clearTimeout(timer);
    }
  }

  /** « Réessayer » : renvoie la photo déjà réduite, sinon refait la réduction. */
  function retry() {
    if (sentBlob) identify(sentBlob);
    else {
      const item = series.find(other => other.key === sentKey);
      if (item) identifyItem(item);
    }
  }

  function onFileChange(e) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // permet de choisir à nouveau les mêmes photos
    if (files.length === 0) return;
    // Appareil photo : photo prise à l'instant (sa position a un sens) ;
    // galerie : la photo peut dater d'un autre jour
    const fromCamera = e.target === cameraInputRef.current;
    // Depuis l'écran de choix ou le résultat : on complète la série
    if (step === 'choosing' || step === 'result') appendFiles(files, fromCamera);
    else startSeries(files, fromCamera);
  }

  function restart() {
    abortRef.current?.abort();
    askPositionRef.current?.(false); // « Utiliser ta position ? » ouvert : fermé
    positionRef.current = null;
    setSkyChecked(false);
    releaseSeries();
    resetResult();
    setNotice(null);
    setStep('idle');
  }

  // « Importer » de la barre du haut touché alors qu'on est déjà ici :
  // TopNav envoie NEW_PHOTO_EVENT et on repart de zéro (choix des photos)
  const onNewPhoto = useEffectEvent(() => restart());
  useEffect(() => {
    const listener = () => onNewPhoto();
    window.addEventListener(NEW_PHOTO_EVENT, listener);
    return () => window.removeEventListener(NEW_PHOTO_EVENT, listener);
  }, []);

  /** « Scanner un autre avion » après un ajout : rouvre directement l'appareil photo. */
  function scanAgain() {
    restart();
    setCameraMode('new');
  }

  /** Photos prises avec l'appareil photo intégré (rafale). */
  function onBurstDone(files) {
    const mode = cameraMode;
    setCameraMode(null);
    if (files.length === 0) return;
    if (mode === 'append') appendFiles(files, true);
    else startSeries(files, true);
  }

  // Photo proposée à l'envoi : la plus nette, tant que l'utilisateur n'en a
  // pas touché une autre
  const best = sharpestIndex(series);
  const bestKey = best >= 0 ? series[best].key : null;
  const proposedSentKey = sentByUser ? sentKey : (bestKey ?? sentKey);

  /** Photos à envoyer au Hangar : les photos gardées, réduites à 1024 px. */
  async function prepareKeptPhotos() {
    const photos = [];
    for (const key of keptKeys) {
      let blob = storageBlobsRef.current.get(key);
      if (!blob) {
        const item = series.find(other => other.key === key);
        if (!item) continue;
        blob = await imageCompression(item.file, STORAGE_COMPRESSION);
        storageBlobsRef.current.set(key, blob);
      }
      photos.push({ key, blob });
    }
    return photos;
  }

  /** Coche ou décoche une photo gardée (1 à 3 ; la couverture suit). */
  function toggleKept(key) {
    if (keptKeys.includes(key)) {
      if (keptKeys.length === 1) return;                 // au moins une photo
      const next = keptKeys.filter(other => other !== key);
      setKeptKeys(next);
      if (coverKey === key) setCoverKey(next[0]);
    } else if (keptKeys.length < MAX_KEPT) {
      setKeptKeys([...keptKeys, key]);
    }
  }

  /** Choisit la couverture parmi les photos gardées. */
  function chooseCover(key) {
    if (keptKeys.includes(key)) setCoverKey(key);
  }

  const photoChoice = {
    items: series,
    bestKey,
    keptKeys,
    coverKey,
    canAddMore: series.length < MAX_SERIES,
    notice,
    resumeNotice,
    toggleKept,
    chooseCover,
    onAdd: () => galleryInputRef.current?.click(),
    prepare: prepareKeptPhotos,
  };

  // Avion à afficher : celui choisi par l'utilisateur, sinon le 1er candidat
  // de Gemini s'il est sûr (isConfident). Sinon null → « Je ne suis pas sûr ».
  const autoId = result && isConfident(result) ? candidateKey(result.candidats[0]) : null;
  const shownId = chosenId ?? autoId;

  // Fiche d'un avion : celle renvoyée par l'analyse, sinon la ligne du
  // catalogue léger (avion trouvé par la recherche)
  const catalogueById = new Map(catalogue.map(aircraft => [aircraft.id, aircraft]));
  const ficheFor = id => result?.fichesById?.[id] ?? catalogueById.get(id) ?? null;

  /** Choix de l'utilisateur (candidat ou recherche) : on affiche cet avion. */
  function choose(id) {
    setChosenId(id);
    setCorrecting(false);
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col lg:min-h-0 lg:flex-1 lg:max-w-2xl">
      {/* Fond ciel : partout sauf pendant l'analyse (écran bleu nuit) */}
      {step !== 'loading' && <SkyBackground />}

      {/* Champs fichier masqués, ouverts par les boutons. L'appareil photo
          ne prend qu'une photo à la fois ; la galerie en accepte plusieurs. */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onFileChange}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={onFileChange}
      />

      {/* Appareil photo intégré : plein écran, au-dessus de l'étape en cours */}
      {cameraMode && (
        <CameraBurst
          max={MAX_SERIES}
          already={cameraMode === 'append' ? series.length : 0}
          onDone={onBurstDone}
          onCancel={() => setCameraMode(null)}
          onNativeCamera={() => {
            setCameraMode(null);
            // Appelé dans le geste de l'utilisateur (clic) : le navigateur l'autorise
            cameraInputRef.current?.click();
          }}
        />
      )}

      {step === 'idle' && (
        <IdleView
          onCamera={() => setCameraMode('new')}
          onGallery={() => galleryInputRef.current?.click()}
          onDropFiles={startSeries}
        />
      )}

      {step === 'choosing' && (
        <SeriesView
          items={series}
          bestKey={bestKey}
          selectedKey={proposedSentKey}
          notice={notice}
          canAddMore={series.length < MAX_SERIES}
          onSelect={key => { setSentKey(key); setSentByUser(true); }}
          onAddCamera={() => setCameraMode('append')}
          onAddGallery={() => galleryInputRef.current?.click()}
          onIdentify={() => {
            const item = series.find(other => other.key === proposedSentKey);
            if (!item) return;
            setSentKey(item.key);
            identifyItem(item);
          }}
          onRestart={restart}
        />
      )}

      {step === 'locating' && (
        <LocationView onAnswer={accepted => askPositionRef.current?.(accepted)} onCancel={restart} />
      )}

      {step === 'loading' && <LoadingView preview={preview} sky={skyChecked} onCancel={restart} />}

      {step === 'resume-failed' && <ResumeFailedView onRestart={restart} />}

      {step === 'quota' && <QuotaView />}

      {step === 'error' && (
        <ErrorView
          message={error}
          onRetry={canRetry && (sentBlob || series.some(item => item.key === sentKey)) ? retry : null}
          onRestart={restart}
        />
      )}

      {step === 'result' && result && (
        shownId && !correcting ? (
          <AircraftResult
            key={shownId}
            preview={preview}
            photoChoice={photoChoice}
            attemptId={attemptId}
            initialPlace={initialPlace}
            result={result}
            aircraftId={shownId}
            fiche={ficheFor(shownId)}
            chosenByUser={chosenId !== null}
            loggedIn={loggedIn}
            autoSave={autoSave}
            onCorrect={() => setCorrecting(true)}
            onRestart={restart}
            onScanAgain={scanAgain}
          />
        ) : (
          // Sans avion affiché : « Je ne suis pas sûr ». Après « Ce n'est
          // pas ça » : les autres candidats et la recherche, avec un retour.
          <CandidatesView
            preview={preview}
            result={result}
            catalogue={catalogue}
            rejectedId={shownId}
            onChoose={choose}
            onBack={shownId ? () => setCorrecting(false) : restart}
            onRestart={restart}
          />
        )
      )}
    </main>
  );
}


// ─── Étape 1 : choix de la photo ─────────────────────────────────────────────

function IdleView({ onCamera, onGallery, onDropFiles }) {
  const [dragging, setDragging] = useState(false);

  function onDrop(event) {
    event.preventDefault();
    setDragging(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) onDropFiles(files);
  }

  return (
    <div className="flex flex-1 flex-col px-6 pt-3 pb-8">
      <BackButton />
      <div className="flex flex-1 flex-col justify-center gap-3 text-center">
        <h1 className="typo-title-lg text-ink">Scanner un avion</h1>
        <p className="typo-body-lg text-ink-muted">
          Cadre l’avion en entier, de profil si possible. On s’occupe du reste.
        </p>
      </div>

      {/* Téléphone : appareil photo ou galerie */}
      <div className="flex flex-col gap-3.5 lg:hidden">
        <button type="button" onClick={onCamera} className={PRIMARY_BUTTON}>
          <CameraIcon />
          Prendre une photo
        </button>
        <button type="button" onClick={onGallery} className={OUTLINE_BUTTON}>
          <ImageIcon />
          Choisir dans la galerie
        </button>
      </div>

      {/* Ordinateur : glisser la photo d'un appareil photo, ou la choisir */}
      <div
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`hidden flex-col items-center gap-4 rounded-lg border-2 border-dashed px-8 py-12 text-center lg:flex
                    ${dragging ? 'border-brand-blue bg-brand-blue-soft' : 'border-line bg-surface-raised'}`}
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-blue-soft text-brand-blue">
          <ImageIcon className="h-8 w-8" />
        </span>
        <p className="text-lg font-semibold text-ink">Glisse ici les photos de ton appareil photo</p>
        <p className="typo-body-sm max-w-sm text-ink-muted">JPEG, PNG ou HEIC, depuis ta carte mémoire ou ton ordinateur.</p>
        <button type="button" onClick={onGallery} className={`${PRIMARY_BUTTON} max-w-xs`}>
          Choisir des photos sur l’ordinateur
        </button>
      </div>
    </div>
  );
}

// ─── Étape 2 : écran 03 « Analyse en cours… » ────────────────────────────────

/** Coins blancs du cadre de visée, posés sur la photo. */
function ViewfinderCorners() {
  const corner = 'absolute h-11 w-11 border-on-brand';
  return (
    <div aria-hidden="true" className="absolute left-1/2 top-1/2 h-65 w-65 -translate-x-1/2 -translate-y-1/2">
      <span className={`${corner} left-0 top-0 border-l-[3px] border-t-[3px]`} />
      <span className={`${corner} right-0 top-0 border-r-[3px] border-t-[3px]`} />
      <span className={`${corner} bottom-0 left-0 border-b-[3px] border-l-[3px]`} />
      <span className={`${corner} bottom-0 right-0 border-b-[3px] border-r-[3px]`} />
    </div>
  );
}

/**
 * Radar posé sur la photo pendant l'analyse : trois cercles, une croix, un
 * faisceau qui tourne (classe radar-beam) et trois échos qui clignotent.
 * Décor seulement (aria-hidden) ; immobile si l'utilisateur a demandé moins
 * d'animations (motion-safe:).
 */
const RADAR_BLIPS = [
  { top: '28%', left: '64%', delay: '0.5s' },
  { top: '62%', left: '30%', delay: '1.3s' },
  { top: '70%', left: '72%', delay: '1.9s' },
];

function RadarSweep() {
  return (
    <div
      aria-hidden="true"
      className="absolute left-1/2 top-1/2 h-60 w-60 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full
                 border border-brand-cyan/60 bg-brand-navy/25"
    >
      {/* Cercles et croix du radar */}
      <span className="absolute inset-[16%] rounded-full border border-brand-cyan/40" />
      <span className="absolute inset-[33%] rounded-full border border-brand-cyan/40" />
      <span className="absolute inset-x-0 top-1/2 h-px bg-brand-cyan/30" />
      <span className="absolute inset-y-0 left-1/2 w-px bg-brand-cyan/30" />
      {/* Faisceau qui tourne */}
      <span className="radar-beam absolute inset-0 rounded-full motion-safe:animate-radar-sweep" />
      {/* Échos */}
      {RADAR_BLIPS.map(({ top, left, delay }) => (
        <span
          key={top}
          className="absolute h-2 w-2 rounded-full bg-brand-cyan opacity-0 motion-safe:animate-radar-blip"
          style={{ top, left, animationDelay: delay }}
        />
      ))}
    </div>
  );
}

/**
 * Barre de progression : la durée réelle de l'analyse n'est pas connue,
 * la barre avance donc doucement jusqu'à 90 % puis attend la réponse.
 */
function ProgressBar() {
  const [width, setWidth] = useState('5%');
  useEffect(() => {
    // Lancée juste après l'affichage pour que la transition CSS se déclenche
    const id = requestAnimationFrame(() => setWidth('90%'));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-on-brand/15">
      <div
        className="h-full rounded-full bg-brand-blue transition-[width] duration-6000 ease-out"
        style={{ width }}
      />
    </div>
  );
}

// ─── Étape 1c : « Utiliser ta position ? » ───────────────────────────────────

function LocationView({ onAnswer, onCancel }) {
  return (
    <div className="flex flex-1 flex-col px-6 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-blue-soft text-brand-blue">
          <MapPinIcon className="h-8 w-8" />
        </span>
        <h1 className="typo-title-md text-ink">Utiliser ta position ?</h1>
        <p className="typo-body text-ink-muted">
          Pour reconnaître les avions qui passent au-dessus de toi. Elle sert seulement à cette
          analyse, arrondie à 1 km, et n’est jamais enregistrée.
        </p>
      </div>
      <div className="flex flex-col gap-2.5">
        <button type="button" onClick={() => onAnswer(true)} className={PRIMARY_BUTTON}>
          Utiliser ma position
        </button>
        <button type="button" onClick={() => onAnswer(false)} className={OUTLINE_BUTTON}>
          Continuer sans
        </button>
        <button type="button" onClick={onCancel} className={TEXT_LINK}>
          Annuler
        </button>
      </div>
    </div>
  );
}

function LoadingView({ preview, sky = false, onCancel }) {
  return (
    <div className="flex flex-1 flex-col bg-brand-navy">
      {/* Photo de l'utilisateur avec le cadre de visée */}
      <div className="relative h-[64dvh] overflow-hidden bg-linear-to-b from-brand-blue to-brand-blue-soft">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- URL blob locale, next/image ne gère pas blob:
          <img src={preview} alt="Ta photo" className="h-full w-full object-cover" />
        )}
        <RadarSweep />
        <ViewfinderCorners />
      </div>

      {/* Panneau d'analyse */}
      <div className="flex flex-1 flex-col items-center gap-3 px-6 pt-8 pb-6 text-center" aria-live="polite">
        <h1 className="typo-title-lg text-on-brand">Analyse en cours…</h1>
        <p className="text-sm text-on-brand/70">
          {sky
            ? 'On regarde aussi les avions qui passent au-dessus de toi'
            : 'On compare ta photo aux avions du catalogue'}
        </p>
        <ProgressBar />
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 min-h-11 px-6 text-[15px] font-semibold text-on-brand"
        >
          Annuler
        </button>
      </div>
    </div>
  );
}

// ─── Étape 1b : plusieurs photos du même avion ──────────────────────────────

/**
 * Miniatures de la série. Aucune photo n'est écartée : la plus nette porte
 * le badge « La plus nette » et est proposée à l'analyse, mais l'utilisateur
 * peut en toucher une autre. Taille et exposition ne sont que des indices.
 */
function SeriesView({ items, bestKey, selectedKey, notice, canAddMore, onSelect, onAddCamera, onAddGallery, onIdentify, onRestart }) {
  const selected = items.find(item => item.key === selectedKey);
  const scoring = items.some(item => !item.quality);

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 px-6 pt-8 pb-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="typo-title-lg text-ink">Tes photos</h1>
          <p className="typo-body text-ink-muted">
            Prends d’autres photos du même avion si tu veux, puis touche celle à analyser.
            On te propose la plus nette, c’est toi qui choisis.
          </p>
          <p className="typo-data text-ink-muted">{items.length} / {MAX_SERIES} photos</p>
        </div>

        {notice && <p role="status" className="typo-body-sm rounded-md bg-brand-blue-soft px-3.5 py-3 text-ink">{notice}</p>}

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map(item => (
            <li key={item.key}>
              <button
                type="button"
                onClick={() => onSelect(item.key)}
                aria-pressed={item.key === selectedKey}
                className={`flex w-full flex-col gap-1.5 rounded-sm border-2 p-1 text-left ${
                  item.key === selectedKey ? 'border-brand-blue bg-brand-blue-soft' : 'border-transparent'
                }`}
              >
                <Thumb item={item} />
                <QualityHints item={item} isBest={item.key === bestKey} />
              </button>
            </li>
          ))}
        </ul>

        {canAddMore && (
          <div className="flex gap-3">
            <button type="button" onClick={onAddCamera} className={`${OUTLINE_BUTTON} lg:hidden`}>
              <CameraIcon />
              Une autre photo
            </button>
            <button type="button" onClick={onAddGallery} className={OUTLINE_BUTTON}>
              <ImageIcon />
              Ajouter
            </button>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 flex flex-col gap-2.5 border-t border-line bg-surface px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onIdentify}
          disabled={!selected || selected.quality?.readable === false}
          className={`${PRIMARY_BUTTON} disabled:opacity-60`}
        >
          {scoring ? 'Mesure de la netteté…' : 'Identifier cet avion'}
        </button>
        <button type="button" onClick={onRestart} className={TEXT_LINK}>
          Recommencer
        </button>
      </div>
    </div>
  );
}

/** Miniature d'une photo de la série (JPEG fabriqué par lib/qualite-photo.js). */
function Thumb({ item, className = '' }) {
  const q = item.quality;
  if (q?.thumbUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- URL blob locale, next/image ne gère pas blob:
      <img src={q.thumbUrl} alt="" className={`aspect-4/3 w-full rounded-sm bg-surface-raised object-cover ${className}`} />
    );
  }
  return (
    <span className={`typo-body-sm flex aspect-4/3 w-full items-center justify-center rounded-sm bg-surface-raised px-2 text-center text-ink-muted ${className}`}>
      {q ? 'Illisible par ce navigateur' : 'Analyse…'}
    </span>
  );
}

/** Badge « La plus nette » et indices (sombre, surexposée, avion petit). */
function QualityHints({ item, isBest }) {
  const q = item.quality;
  if (!q?.readable) return null;
  const hints = [];
  if (q.exposure === 'dark') hints.push('Sombre');
  if (q.exposure === 'bright') hints.push('Surexposée');
  if (q.small) hints.push('Avion petit');
  if (!isBest && hints.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {isBest && (
        <span className="typo-data rounded-full bg-success-soft px-2 py-0.5 text-success">La plus nette</span>
      )}
      {hints.map(hint => (
        <span key={hint} className="typo-data rounded-full bg-surface-raised px-2 py-0.5 text-ink-muted">{hint}</span>
      ))}
    </span>
  );
}

// ─── Mes photos : celles à garder et la couverture ──────────────────────────

/**
 * Après le résultat : l'utilisateur coche les photos à garder (1 à 3) et
 * choisit sa couverture (étoile). Par défaut, la plus nette, en couverture.
 * Les photos non cochées ne sont jamais envoyées.
 */
function KeepPhotos({ choice }) {
  const { items, bestKey, keptKeys, coverKey, canAddMore, notice, resumeNotice, toggleKept, chooseCover, onAdd } = choice;
  const full = keptKeys.length >= MAX_KEPT;

  return (
    <section aria-labelledby="mes-photos" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="mes-photos" className="typo-title-md text-ink">Mes photos</h2>
        <span className="typo-data text-ink-muted">{keptKeys.length} / {MAX_KEPT} gardées</span>
      </div>
      {resumeNotice && <p role="status" className="typo-body-sm rounded-md bg-brand-blue-soft px-3.5 py-3 text-ink">{resumeNotice}</p>}
      {notice && <p role="status" className="typo-body-sm rounded-md bg-brand-blue-soft px-3.5 py-3 text-ink">{notice}</p>}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map(item => {
          const kept = keptKeys.includes(item.key);
          const cover = item.key === coverKey;
          const readable = item.quality?.readable !== false;
          return (
            <li key={item.key} className="flex flex-col gap-1">
              <Thumb item={item} className={kept ? '' : 'opacity-50'} />
              <QualityHints item={item} isBest={item.key === bestKey} />
              <label className="typo-body-sm flex min-h-11 items-center gap-2 text-ink">
                <input
                  type="checkbox"
                  checked={kept}
                  // La dernière photo cochée ne se décoche pas ; 5 au plus
                  disabled={!readable || (kept && keptKeys.length === 1) || (!kept && full)}
                  onChange={() => toggleKept(item.key)}
                  className="h-5 w-5 accent-brand-blue"
                />
                Garder
              </label>
              <button
                type="button"
                onClick={() => chooseCover(item.key)}
                disabled={!kept}
                aria-pressed={cover}
                className={`typo-body-sm flex min-h-11 items-center gap-2 text-left disabled:opacity-40 ${
                  cover ? 'font-semibold text-brand-blue' : 'text-ink-muted'
                }`}
              >
                <StarIcon className="h-5 w-5" filled={cover} />
                {cover ? 'Couverture' : 'En couverture'}
              </button>
            </li>
          );
        })}
      </ul>

      {canAddMore && (
        <button type="button" onClick={onAdd} className={OUTLINE_BUTTON}>
          <ImageIcon />
          Ajouter des photos
        </button>
      )}
    </section>
  );
}

// ─── Étape 3a : avion reconnu (ou choisi par l'utilisateur) ──────────────────

function AircraftResult({
  preview, photoChoice, attemptId, initialPlace, result, aircraftId, fiche, chosenByUser,
  loggedIn, autoSave, onCorrect, onRestart, onScanAgain,
}) {
  const router = useRouter();
  // 'idle' | 'saving' | 'leaving' | 'added' | 'already-seen' | 'gallery-added'
  // Retour d'un visiteur (autoSave) : l'ajout commence tout de suite
  const [saveStep, setSaveStep]   = useState(autoSave ? 'saving' : 'idle');
  const [saveError, setSaveError] = useState(null);
  const [saveInfo, setSaveInfo]   = useState(null);   // { warning } ou { count } après l'ajout
  // Identifiant du catalogue sous lequel l'avion est entré au Hangar (diffère
  // de aircraftId quand une fiche Wikidata « Q… » vient d'être ajoutée)
  const [savedId, setSavedId]     = useState(null);
  // Lieu prérempli : celui saisi avant une reconnexion, sinon le dernier lieu
  // utilisé (souvent le même meeting). Ce composant ne s'affiche qu'après
  // une analyse, jamais au rendu serveur : localStorage est donc lisible ici.
  const [place, setPlace]         = useState(() => initialPlace || readLastPlace());
  const resultRef = useRef(null);
  const placeInputRef = useRef(null);

  // Le clavier mobile réduit la zone visible sans toujours changer la hauteur CSS du viewport.
  useEffect(() => {
    const viewport = window.visualViewport;
    const resultPanel = resultRef.current;
    if (!viewport || !resultPanel) return;

    function resizeResult() {
      if (viewport.scale !== 1) {
        resultPanel.style.removeProperty('--result-viewport-height');
        return;
      }

      resultPanel.style.setProperty('--result-viewport-height', viewport.height + 'px');
      const placeInput = placeInputRef.current;
      if (placeInput && document.activeElement === placeInput && viewport.height < window.innerHeight) {
        placeInput.scrollIntoView({ block: 'nearest' });
      }
    }

    resizeResult();
    viewport.addEventListener('resize', resizeResult);
    return () => viewport.removeEventListener('resize', resizeResult);
  }, []);

  // Fiche du catalogue ou de Wikidata ; si elle manque, on affiche au moins
  // le nom donné par Gemini
  const [first] = result.candidats;
  // Proposition d'origine de Gemini (avant le croisement avec le ciel)
  const gemini = result.premier_gemini ?? first;
  const candidat = result.candidats.find(c => candidateKey(c) === aircraftId);
  const name = fiche?.name ?? candidat?.nom ?? aircraftId;

  // Avion qui peut entrer dans le Hangar : une fiche du catalogue, ou une
  // fiche venue de Wikidata (identifiant « Q… »), qui sera ajoutée au
  // catalogue au moment de l'ajout (app/photo/actions.js). Un visiteur
  // voit alors « Crée ton compte pour garder cet avion ».
  const inCatalogue = Boolean(fiche) && isCatalogueId(fiche.id);
  const fromWikidata = Boolean(fiche) && !isCatalogueId(fiche.id) && /^Q\d+$/.test(fiche.id ?? '');
  const canKeep = inCatalogue || fromWikidata;

  // Points seulement pour un avion proposé par Gemini (même règle que
  // earnsPoints dans lib/points.js) ; trouvé par la recherche : 0 point.
  // Une fiche Wikidata vient toujours d'un candidat de Gemini.
  const proposedIds = proposedCatalogueIds(result);
  const proposedByGemini = result.candidats.some(c => c.aircraft_id === aircraftId);
  const earnsPoints = proposedIds.includes(aircraftId) || (fromWikidata && proposedByGemini);
  const points = earnsPoints ? pointsForRarity(fiche?.rarity) : 0;

  function addToHangar() {
    setSaveError(null);
    setSaveStep('saving');
    save();
  }

  /** Envoie la capture ; ne change l'écran qu'une fois la réponse reçue. */
  async function save() {
    // Photos gardées, réduites à 1024 px pour le Hangar
    let photos;
    try {
      photos = await photoChoice.prepare();
    } catch (err) {
      console.warn('Réduction des photos impossible :', err);
      setSaveError('Une de tes photos n’a pas pu être préparée. Décoche-la et réessaie.');
      setSaveStep('idle');
      return;
    }

    // Fiche Wikidata (« Q… ») : l'avion est d'abord ajouté au catalogue par
    // le serveur, puis il entre au Hangar sous son nouvel identifiant
    let catalogueId = aircraftId;
    let savedProposedIds = proposedIds;
    if (fromWikidata) {
      const added = await addWikidataAircraft({
        wikidataId: aircraftId,
        name: candidat?.nom ?? name,
        category: result.categorie,
      });
      if (!added.ok && added.code === 'logged-out') {
        await savePending({ result, aircraftId, chosenByUser, place, photos, coverKey: photoChoice.coverKey, attemptId, autoSave });
        router.push(loginUrl(RESUME_PATH));
        return;
      }
      if (!added.ok) {
        setSaveError(added.message);
        setSaveStep('idle');
        return;
      }
      catalogueId = added.id;
      if (proposedByGemini) savedProposedIds = [...new Set([...proposedIds, added.id])];
    }

    const saved = await saveSeenCapture({
      aircraftId: catalogueId,
      photos,
      coverKey: photoChoice.coverKey,
      attemptId,
      place,
      // Ce que Gemini avait proposé, gardé même après une correction :
      // l'avion retenu (aircraftId) est celui qui entre au Hangar
      identification: {
        level: result.niveau,
        // 1er candidat de Gemini AVANT le croisement avec le ciel
        proposedName: gemini?.nom ?? null,
        proposedId: isCatalogueId(gemini?.aircraft_id)
          ? gemini.aircraft_id
          : (gemini?.aircraft_id && gemini.aircraft_id === aircraftId ? catalogueId : null),
        proposedIds: savedProposedIds,
        confidence: gemini?.confiance ?? null,  // 0–100, sans la hausse du ciel, converti à l'enregistrement
      },
    });

    if (saved.status === 'logged-out') {
      // Session expirée : on garde le résultat le temps de se reconnecter.
      // Si localStorage refuse, le retour affichera « Reprends la photo ».
      await savePending({ result, aircraftId, chosenByUser, place, photos, coverKey: photoChoice.coverKey, attemptId, autoSave });
      router.push(loginUrl(RESUME_PATH));
      return;
    }
    if (saved.status === 'error') {
      // Les photos réduites restent en mémoire : le bouton devient « Réessayer »
      setSaveError(saved.message);
      setSaveStep('idle');
      return;
    }
    if (saved.status === 'gallery-full') {
      // Avion déjà vu : 3 photos au plus dans sa galerie, rien n'a été envoyé
      setSaveError(saved.room === 0
        ? `Tu as déjà ${MAX_KEPT} photos de cet avion. Supprimes-en depuis sa fiche dans ton Hangar pour en ajouter.`
        : `Tu as déjà vu cet avion : il reste de la place pour ${saved.room} photo${saved.room > 1 ? 's' : ''} dans sa galerie. Décoche des photos et réessaie.`);
      setSaveStep('idle');
      return;
    }
    writeLastPlace(place.trim());
    setSavedId(catalogueId);
    setSaveInfo({ warning: saved.warning ?? null, count: saved.count ?? 0 });
    setSaveStep(saved.status); // 'added', 'gallery-added' ou 'already-seen'
  }

  // Retour d'un visiteur après l'inscription ou la connexion : ajout
  // automatique, une seule fois (la ref évite un double envoi en
  // développement, où React lance les effets deux fois).
  const autoSaveStarted = useRef(false);
  const startAutoSave = useEffectEvent(() => save());
  useEffect(() => {
    if (!autoSave || autoSaveStarted.current) return;
    autoSaveStarted.current = true;
    startAutoSave();
  }, [autoSave]);

  /**
   * Visiteur : garde le résultat, puis l'envoie s'inscrire ou se connecter.
   * Si localStorage refuse, le retour affichera « Reprends la photo ».
   */
  async function keepForLater(target) {
    setSaveStep('leaving');
    let photos = [];
    try {
      photos = await photoChoice.prepare();
    } catch (err) {
      console.warn('Réduction des photos impossible :', err);
    }
    // Sans photo, le retour affichera « Reprends la photo »
    if (photos.length > 0) {
      await savePending({ result, aircraftId, chosenByUser, place, photos, coverKey: photoChoice.coverKey, attemptId, autoSave: true });
    }
    router.push(target);
  }

  if (saveStep === 'added' || saveStep === 'already-seen' || saveStep === 'gallery-added') {
    return (
      <SavedView
        aircraftId={savedId ?? aircraftId}
        name={name}
        rarity={fiche?.rarity}
        points={saveStep === 'added' ? points : null}
        earnsPoints={earnsPoints}
        galleryCount={saveStep === 'gallery-added' ? saveInfo?.count ?? 0 : 0}
        warning={saveInfo?.warning ?? null}
        onScanAgain={onScanAgain}
      />
    );
  }

  const canAdd = canKeep && photoChoice.keptKeys.length > 0 && attemptId;

  return (
    <div
      ref={resultRef}
      className="flex h-[min(100dvh,var(--result-viewport-height,100dvh))] flex-col lg:h-auto lg:flex-1"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-6 pt-8 pb-4 [&>*]:shrink-0 lg:overflow-visible">
        <UserPhoto preview={preview} />

        <div className="flex flex-col gap-3">
          <p className="typo-data flex items-center gap-1.5 text-success">
            <CheckIcon className="h-4 w-4" />
            {chosenByUser
              ? 'Choisi par toi'
              : `Identifié · ${first.confiance} %`}
          </p>
          {/* Niveau atteint par l'analyse, toujours affiché */}
          <p className="typo-body-sm text-ink-muted">{levelText(result)}</p>
          {candidat?.vol && <SkyLine vol={candidat.vol} confirmed={candidat.source !== 'ciel'} />}

          {fiche?.rarity && (
            <div>
              <RarityTag rarity={fiche.rarity} />
            </div>
          )}

          <div>
            <h1 className="typo-display-xl text-ink">{name}</h1>
            {fiche?.manufacturer && (
              <p className="typo-body text-ink-muted">{fiche.manufacturer}</p>
            )}
          </div>

          {/* Indices vus sur la photo : seulement pour l'avion que Gemini a reconnu */}
          {!chosenByUser && <HintList result={result} />}
        </div>

        {/* Choisi par la recherche : il entre au Hangar, sans points */}
        {inCatalogue && !earnsPoints && (
          <p className="typo-body-sm rounded-md bg-brand-blue-soft px-3.5 py-3 text-ink">
            Choisi dans le catalogue : il rejoindra ton Hangar, mais sans points. Seuls les avions
            proposés par l’analyse en rapportent.
          </p>
        )}

        {/* Mes photos : celles à garder (1 à 3) et la couverture */}
        {canAdd && <KeepPhotos choice={photoChoice} />}

        {canAdd ? (
          // Lieu facultatif, en texte libre (jamais de position GPS)
          <label className="flex w-full flex-col gap-1.5">
            <span className="typo-data text-ink-muted">Lieu (facultatif)</span>
            <span className="flex h-13 items-center gap-2.5 rounded-md border border-line bg-surface-raised px-3.5 text-ink-muted">
              <MapPinIcon className="h-4.5 w-4.5" />
              <input
                ref={placeInputRef}
                type="text"
                value={place}
                onChange={e => setPlace(e.target.value)}
                maxLength={120}
                enterKeyHint="done"
                placeholder="Ex. Meeting de La Ferté-Alais"
                className="typo-body h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-muted"
              />
            </span>
          </label>
        ) : (
          // Avion absent du catalogue : pas de capture possible (clé étrangère)
          <p className="typo-body-sm rounded-md bg-brand-blue-soft px-3.5 py-3 text-ink">
            Cet avion n’est pas encore dans notre catalogue : il ne peut pas rejoindre ton Hangar pour l’instant.
          </p>
        )}

        {fiche?.description && <p className="typo-body text-ink">{fiche.description}</p>}

        {/* Copilote (chatbot n8n), sous la fiche : seulement pour un avion
            reconnu par l'analyse (pas choisi à la main) et un compte connecté */}
        {loggedIn && !chosenByUser && <CopiloteChat aircraftName={name} />}

        <div className="flex flex-col items-center">
          <button type="button" onClick={onCorrect} className={TEXT_LINK}>
            Ce n’est pas ça
          </button>
          {canAdd && (
            <button type="button" onClick={onRestart} className={TEXT_LINK}>
              Reprendre la photo
            </button>
          )}
        </div>
      </div>

      {/* Sur mobile, la zone d’action occupe sa propre ligne sous le contenu défilant.
          On garde le bouton sans bandeau, comme sur le résultat existant. */}
      <div className="flex max-h-1/2 shrink-0 flex-col gap-2.5 overflow-y-auto px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:pointer-events-none lg:sticky lg:bottom-0 lg:max-h-none lg:overflow-visible lg:[&>*]:pointer-events-auto">
        {canAdd && !loggedIn && !autoSave ? (
          // Visiteur : l'avion rejoindra son Hangar une fois le compte créé
          <>
            <p className="typo-body-sm rounded-sm bg-surface-raised px-3 py-2 text-center text-ink-muted">
              Tu veux garder cette photo dans ton Hangar ? Crée ton compte ou connecte-toi :
              l’avion y sera ajouté tout seul.
            </p>
            <button
              type="button"
              onClick={() => keepForLater(SIGN_UP_TO_KEEP)}
              disabled={saveStep === 'leaving'}
              className={`${PRIMARY_BUTTON} disabled:opacity-60`}
            >
              Crée ton compte pour garder cet avion
            </button>
            <button
              type="button"
              onClick={() => keepForLater(loginUrl(RESUME_PATH))}
              disabled={saveStep === 'leaving'}
              className={`${TEXT_LINK} disabled:opacity-60`}
            >
              J’ai déjà un compte
            </button>
          </>
        ) : canAdd ? (
          <>
            {saveError && (
              <p role="alert" className="typo-body-sm flex items-center gap-2 self-center rounded-sm bg-surface-raised px-3 py-2 text-danger">
                <AlertIcon className="h-4 w-4 shrink-0" />
                {saveError}
              </p>
            )}
            <button
              type="button"
              onClick={addToHangar}
              disabled={saveStep === 'saving'}
              // btn-3d-plain : sans le liseré clair (seulement le bouton, demande du 11/12/2026)
              className={`${PRIMARY_BUTTON} btn-3d-plain disabled:opacity-60`}
            >
              {saveStep === 'saving'
                ? 'Ajout en cours…'
                : saveError ? 'Réessayer' : 'Ajouter à mon Hangar'}
            </button>
          </>
        ) : (
          <button type="button" onClick={onRestart} className={PRIMARY_BUTTON}>
            Scanner un autre avion
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Étape 3c : ajouté au Hangar (ou déjà dedans) ────────────────────────────

/**
 * Avion ajouté avec des points : confettis, badge qui arrive avec un reflet
 * (ShinyBadge) et « +50 » qui défile (CountUp).
 *
 * points = nombre de points gagnés (« +50 pts », en orange récompense),
 * ou null si l'avion était déjà vu en vrai : on garde la première photo et
 * l'utilisateur ne gagne rien de plus (lien vers sa carte).
 * earnsPoints = false : avion choisi par la recherche, ajouté sans points.
 */
function SavedView({ aircraftId, name, rarity, points, earnsPoints, galleryCount = 0, warning = null, onScanAgain }) {
  const added = points !== null;

  return (
    <div className="flex flex-1 flex-col px-6 pt-8 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center" aria-live="polite">
        {/* Fête : confettis, badge qui arrive avec un reflet, points qui défilent */}
        {added && earnsPoints && <Confetti />}
        {/* Avion à 0 point : pas de badge gagné, badge estompé */}
        <ShinyBadge
          rarity={rarity}
          width={96}
          muted={added && !earnsPoints}
          pop={added}
          shine={added && earnsPoints}
        />
        {added && !earnsPoints ? (
          <>
            <h1 className="typo-title-md text-ink">Ajouté à ton Hangar</h1>
            <p className="typo-body text-ink-muted">
              Le {name} rejoint tes avions vus en vrai. Choisi dans le catalogue, il ne rapporte pas de points.
            </p>
          </>
        ) : added ? (
          <>
            <p className="typo-display-reward text-reward motion-safe:animate-reward-pop">
              +<CountUp value={points} duration={1000} delay={400} />
            </p>
            <h1 className="typo-title-md text-ink">
              Ajouté à ton Hangar · <span className="text-reward-text">+{points} pts</span>
            </h1>
            <p className="typo-body text-ink-muted">Le {name} rejoint tes avions vus en vrai.</p>
          </>
        ) : (
          <>
            <h1 className="typo-title-md text-ink">Déjà dans ton Hangar</h1>
            <p className="typo-body text-ink-muted">
              {galleryCount > 0
                ? `Tu as déjà vu le ${name} en vrai : ${galleryCount > 1 ? `tes ${galleryCount} photos rejoignent` : 'ta photo rejoint'} sa galerie, sans nouveaux points.`
                : `Tu as déjà vu le ${name} en vrai : on garde ta première photo, sans nouveaux points.`}
            </p>
            <Link href={`/hangar/carte/${encodeURIComponent(aircraftId)}`} className={TEXT_LINK}>
              Voir sa carte
            </Link>
          </>
        )}
        {warning && (
          <p role="alert" className="typo-body-sm flex items-center gap-2 text-danger">
            <AlertIcon className="h-4 w-4" />
            {warning}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3.5">
        {/* Rouvre directement l'appareil photo : enchaîner les avions du meeting */}
        <button type="button" onClick={onScanAgain} className={PRIMARY_BUTTON}>
          <CameraIcon />
          Scanner un autre avion
        </button>
        <Link href="/hangar" className={OUTLINE_BUTTON}>
          Voir mon Hangar
        </Link>
      </div>
    </div>
  );
}

// ─── Retour de la connexion sans résultat gardé ──────────────────────────────

function ResumeFailedView({ onRestart }) {
  return (
    <div className="flex flex-1 flex-col px-6 pt-3 pb-8">
      <BackButton />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center" role="alert">
        <CameraIcon className="h-10 w-10 text-brand-blue" />
        <h1 className="typo-title-md text-ink">Reprends la photo</h1>
        <p className="typo-body text-ink-muted">
          Ta photo n’a pas pu être gardée pendant la connexion (autre navigateur, ou plus de 24 h).
          Reprends-la pour l’ajouter à ton Hangar.
        </p>
      </div>
      <button type="button" onClick={onRestart} className={PRIMARY_BUTTON}>
        Reprendre la photo
      </button>
    </div>
  );
}

// ─── Visiteur : limite d'analyses atteinte ───────────────────────────────────

function QuotaView() {
  return (
    <div className="flex flex-1 flex-col px-6 pt-3 pb-8">
      <BackButton />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center" role="alert">
        <CameraIcon className="h-10 w-10 text-brand-blue" />
        <h1 className="typo-title-md text-ink">Crée un compte pour continuer à identifier des avions</h1>
        <p className="typo-body text-ink-muted">
          Sans compte, le nombre d’analyses est limité. Le compte est gratuit, et chaque avion vu en
          vrai rejoint ton Hangar avec ses points et son badge.
        </p>
      </div>
      <div className="flex flex-col items-center gap-3.5">
        <Link href={`/inscription?suivant=${encodeURIComponent('/photo')}`} className={PRIMARY_BUTTON}>
          Créer un compte
        </Link>
        <Link href={loginUrl('/photo')} className={TEXT_LINK}>
          J’ai déjà un compte
        </Link>
      </div>
    </div>
  );
}

// ─── Étape 3b : « Je ne suis pas sûr » / « Ce n'est pas ça » ─────────────────

/**
 * Sans avion affiché (confiance < 70, ou seulement une catégorie) :
 * « Je ne suis pas sûr », les candidats avec leur pourcentage, et « Ce n'est
 * pas ça » qui ouvre la recherche dans le catalogue.
 * Après « Ce n'est pas ça » sur un résultat (rejectedId) : les autres
 * candidats et la recherche tout de suite, avec un retour au résultat.
 */
function CandidatesView({ preview, result, catalogue, rejectedId, onChoose, onBack, onRestart }) {
  const correcting = Boolean(rejectedId);
  const candidats = result.candidats.filter(c => candidateKey(c) !== rejectedId);
  // Fiche légère du catalogue : pour les avions proposés par le ciel
  const catalogueById = new Map(catalogue.map(aircraft => [aircraft.id, aircraft]));
  // Rien à proposer : la recherche s'ouvre directement
  const [searching, setSearching] = useState(correcting || result.candidats.length === 0);

  let intro;
  if (result.candidats.length === 0) {
    intro = result.invalid
      ? 'L’analyse n’a pas abouti. Cherche ton avion dans le catalogue, ou reprends la photo.'
      : 'Je n’ai pas pu identifier d’avion sur cette photo. Rapproche-toi ou reprends-la, ou cherche-le dans le catalogue.';
  } else if (correcting) {
    intro = candidats.length > 0
      ? 'C’est peut-être l’un de ceux-ci. Sinon, cherche-le dans le catalogue.'
      : 'Cherche ton avion dans le catalogue.';
  } else {
    intro = 'Ton avion est peut-être l’un de ceux-ci. Choisis le bon pour ouvrir sa fiche.';
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* Barre titre avec retour */}
      <button
        type="button"
        onClick={onBack}
        className="flex h-13 items-center gap-1.5 self-start px-4 text-base font-semibold text-ink"
      >
        <ChevronLeftIcon className="h-6 w-6" />
        Résultat
      </button>

      <div className="flex flex-col gap-3.5 px-6 pt-2 pb-8">
        <UserPhoto preview={preview} className="h-40" />

        <div className="flex flex-col gap-1.5">
          <h1 className="typo-title-lg text-ink">{correcting ? 'Ce n’est pas ça ?' : 'Je ne suis pas sûr'}</h1>
          {/* Niveau atteint par l'analyse, toujours affiché */}
          <p className="typo-data text-ink-muted">{levelText(result)}</p>
          <p className="typo-body text-ink-muted">{intro}</p>
        </div>

        {!correcting && <HintList result={result} />}

        {result.ciel?.mode === 'proposition' && (
          <p className="typo-body-sm text-ink">
            Avions repérés en direct autour de toi au moment de la photo.
            <span className="typo-credit block text-ink-muted">Vols : adsb.lol (ODbL)</span>
          </p>
        )}

        {candidats.length > 0 && (
          <ul className="flex flex-col gap-3.5">
            {candidats.map(candidat => (
              <li key={candidateKey(candidat)}>
                <CandidateRow
                  name={result.fichesById?.[candidat.aircraft_id]?.name ?? candidat.nom}
                  fiche={result.fichesById?.[candidat.aircraft_id] ?? catalogueById.get(candidat.aircraft_id)}
                  percent={candidat.confiance}
                  note={candidat.source === 'ciel' ? distanceText(candidat.vol) : null}
                  onChoose={() => onChoose(candidateKey(candidat))}
                />
              </li>
            ))}
          </ul>
        )}

        {searching ? (
          <CatalogueSearch catalogue={catalogue} onChoose={onChoose} />
        ) : (
          <button type="button" onClick={() => setSearching(true)} className={OUTLINE_BUTTON}>
            Ce n’est pas ça
          </button>
        )}

        <div className="flex flex-col items-center">
          <button type="button" onClick={onRestart} className={TEXT_LINK}>
            Reprendre la photo
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Ligne d'un avion (composant « Ligne avion » du Figma), avec le
 * pourcentage de confiance de Gemini pour un candidat.
 */
function CandidateRow({ name, fiche, percent = null, note = null, onChoose }) {
  const details = [fiche?.manufacturer, CATEGORY_LABELS[fiche?.category]].filter(Boolean).join(' · ');

  return (
    <button
      type="button"
      onClick={onChoose}
      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface-raised
                 py-3 pl-3 pr-3.5 text-left active:bg-brand-blue-soft"
    >
      {/* Vignette : dégradé + avion (pas de photo Commons ici, faute de place pour le crédit) */}
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-sm bg-linear-to-b from-brand-blue to-brand-blue-soft text-on-brand">
        <PlaneIcon className="h-6.5 w-6.5" strokeWidth={1.5} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="typo-item-title truncate text-ink">{name}</span>
        {details && <span className="truncate text-xs text-ink-muted">{details}</span>}
      </span>
      {note ? (
        <span className="typo-data shrink-0 text-ink-muted">{note}</span>
      ) : percent !== null && (
        <span className="typo-data shrink-0 text-ink-muted">{percent} %</span>
      )}
      <ChevronRightIcon className="h-4.5 w-4.5 text-ink" />
    </button>
  );
}

/**
 * Recherche dans le catalogue, sans quitter l'écran (la photo est gardée).
 * Par nom ou constructeur, sans tenir compte des majuscules ni des accents.
 * Un avion trouvé ici rejoint le Hangar sans points (lib/points.js).
 */
function CatalogueSearch({ catalogue, onChoose }) {
  const [query, setQuery] = useState('');
  const search = normalizeText(query);
  const results = search.length < SEARCH_MIN_LENGTH ? [] : catalogue
    .filter(aircraft => normalizeText(aircraft.name).includes(search)
                     || normalizeText(aircraft.manufacturer).includes(search))
    .slice(0, SEARCH_MAX_RESULTS);

  return (
    <div className="flex flex-col gap-3">
      <label
        className="flex h-13 items-center gap-2.5 rounded-md border-[1.5px] border-line
                   bg-surface-raised px-3.5 focus-within:border-ink"
      >
        <SearchIcon className="h-5 w-5 text-ink" />
        <span className="sr-only">Chercher un avion dans le catalogue, par nom ou constructeur</span>
        <input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Chercher dans le catalogue"
          autoComplete="off"
          enterKeyHint="search"
          className="typo-body min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-muted"
        />
      </label>
      <p className="typo-body-sm text-ink-muted">
        Un avion choisi ici rejoint ton Hangar sans points : seuls les avions proposés par l’analyse en rapportent.
      </p>

      {search.length >= SEARCH_MIN_LENGTH && (
        results.length > 0 ? (
          <ul className="flex flex-col gap-3" aria-live="polite">
            {results.map(aircraft => (
              <li key={aircraft.id}>
                <CandidateRow name={aircraft.name} fiche={aircraft} onChoose={() => onChoose(aircraft.id)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="typo-body-sm text-ink-muted" aria-live="polite">
            {catalogue.length === 0
              ? 'Le catalogue est indisponible pour l’instant. Reprends la photo dans un moment.'
              : 'Aucun avion du catalogue ne correspond.'}
          </p>
        )
      )}
    </div>
  );
}

/**
 * Croisement avec le ciel en direct : « Confirmé par le ciel en direct » et
 * le vol le plus proche, ou, pour un avion proposé par le ciel, sa distance.
 * Source adsb.lol toujours citée (licence ODbL).
 */
function SkyLine({ vol, confirmed }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md bg-brand-blue-soft px-3.5 py-3">
      <p className="typo-data flex items-center gap-1.5 text-success">
        <CheckIcon className="h-4 w-4" />
        {confirmed ? 'Confirmé par le ciel en direct' : 'Repéré par le ciel en direct'}
      </p>
      <p className="typo-body-sm text-ink">{flightText(vol)} · {distanceText(vol)}</p>
      <p className="typo-credit text-ink-muted">Vols : adsb.lol (ODbL)</p>
    </div>
  );
}

/** Indices vus sur la photo, et l'immatriculation si Gemini l'a lue. */
function HintList({ result }) {
  const indices = result.indices ?? [];
  if (indices.length === 0 && !result.immatriculation) return null;

  return (
    <ul className="flex flex-col gap-1.5">
      {indices.map(indice => (
        <li key={indice} className="typo-body-sm flex gap-2 text-ink">
          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-blue" />
          {indice}
        </li>
      ))}
      {result.immatriculation && (
        <li className="typo-body-sm flex gap-2 text-ink">
          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-blue" />
          <span>Immatriculation lue : <span className="font-mono">{result.immatriculation}</span></span>
        </li>
      )}
    </ul>
  );
}

// ─── Étape 4 : erreur ────────────────────────────────────────────────────────

function ErrorView({ message, onRetry, onRestart }) {
  return (
    <div className="flex flex-1 flex-col px-6 pt-3 pb-8">
      <BackButton />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center" role="alert">
        <AlertIcon className="h-10 w-10 text-danger" />
        <h1 className="typo-title-md text-ink">Oups, ça n’a pas marché</h1>
        <p className="typo-body text-ink-muted">{message}</p>
      </div>

      <div className="flex flex-col items-center gap-3.5">
        {onRetry && (
          <button type="button" onClick={onRetry} className={PRIMARY_BUTTON}>
            Réessayer
          </button>
        )}
        <button type="button" onClick={onRestart} className={onRetry ? TEXT_LINK : PRIMARY_BUTTON}>
          Reprendre la photo
        </button>
      </div>
    </div>
  );
}

// ─── Photo prise par l'utilisateur ───────────────────────────────────────────

function UserPhoto({ preview, className = 'aspect-4/3' }) {
  if (!preview) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- URL blob locale, next/image ne gère pas blob:
    <img
      src={preview}
      alt="Ta photo"
      className={`w-full rounded-[18px] bg-surface-raised object-cover ${className}`}
    />
  );
}
