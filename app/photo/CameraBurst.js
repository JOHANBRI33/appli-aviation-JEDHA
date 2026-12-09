'use client';

/**
 * app/photo/CameraBurst.js — appareil photo intégré à l'appli, en rafale
 *
 * Pourquoi : le champ <input capture> ouvre l'appareil photo du téléphone,
 * qui demande « Reprendre / Utiliser la photo » après CHAQUE photo. Impossible
 * de mitrailler un avion qui passe. Ici, l'image de la caméra s'affiche dans
 * l'appli (getUserMedia) et chaque photo est une image de cette vidéo :
 *   - un appui sur le déclencheur = une photo ;
 *   - le doigt maintenu = une rafale (une photo toutes les BURST_INTERVAL_MS) ;
 *   - 10 photos au plus par série (prop `max`, en comptant celles déjà prises) ;
 *   - « Terminer » rend les photos à l'écran « Tes photos » (badge « La plus
 *     nette », choix de la photo analysée, photos à garder).
 *
 * Rien ne part sur Internet ici : les photos restent dans le téléphone.
 * Caméra refusée ou indisponible : on propose l'appareil photo du téléphone
 * (prop `onNativeCamera`, ancien fonctionnement, une photo à la fois).
 * La caméra est coupée dès que l'écran se ferme.
 *
 * Aucune dépendance. Nécessite une adresse sécurisée (https ou localhost).
 */

import { useEffect, useRef, useState } from 'react';

const BURST_INTERVAL_MS = 300;  // rafale : une photo toutes les 0,3 s
const JPEG_QUALITY = 0.92;
const FINISH_WAIT_MS = 1_500;   // attente maximale des dernières photos en cours d'enregistrement

/**
 * @param {object}   props
 * @param {number}   props.max            photos au plus dans la série (10)
 * @param {number}   [props.already=0]    photos déjà dans la série (ajout depuis « Tes photos »)
 * @param {(files: File[]) => void} props.onDone   photos prises (JPEG)
 * @param {() => void} props.onCancel     fermer sans rien garder
 * @param {() => void} props.onNativeCamera  ouvrir l'appareil photo du téléphone à la place
 */
export default function CameraBurst({ max, already = 0, onDone, onCancel, onNativeCamera }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const takenRef = useRef(0);       // photos déclenchées (compté tout de suite, avant l'enregistrement)
  const shotsRef = useRef([]);      // photos enregistrées : { file, url }
  const [shots, setShots] = useState([]);
  const [taken, setTaken] = useState(0);
  const [status, setStatus] = useState('starting'); // 'starting' | 'ready' | 'unavailable'
  const [flash, setFlash] = useState(false);
  const room = Math.max(0, max - already);
  const full = taken >= room;

  // Ouverture de la caméra arrière, coupée à la fermeture de l'écran
  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('unavailable');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (cancelled) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus('ready');
      } catch (err) {
        // Permission refusée, caméra occupée par une autre appli…
        console.warn('Appareil photo intégré indisponible :', err?.name);
        if (!cancelled) setStatus('unavailable');
      }
    }
    start();
    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach(track => track.stop());
      shotsRef.current.forEach(shot => URL.revokeObjectURL(shot.url));
    };
  }, []);

  /** Prend une photo : l'image affichée par la caméra, en JPEG. */
  function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || takenRef.current >= room) {
      stopBurst();
      return;
    }
    takenRef.current += 1;
    setTaken(takenRef.current);
    if (takenRef.current >= room) stopBurst();

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const number = takenRef.current;
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], `rafale-${Date.now()}-${number}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
      shotsRef.current = [...shotsRef.current, { file, url: URL.createObjectURL(blob) }];
      setShots(shotsRef.current);
    }, 'image/jpeg', JPEG_QUALITY);

    // Retour visuel (éclair) et vibration courte quand le téléphone sait faire
    setFlash(true);
    setTimeout(() => setFlash(false), 120);
    navigator.vibrate?.(15);
  }

  function startBurst(event) {
    event.preventDefault();
    if (status !== 'ready' || full) return;
    capture();
    clearInterval(timerRef.current);
    timerRef.current = setInterval(capture, BURST_INTERVAL_MS);
  }

  function stopBurst() {
    clearInterval(timerRef.current);
    timerRef.current = null;
  }

  /** « Terminer » : attend les dernières photos en cours, puis les rend. */
  async function finish() {
    stopBurst();
    const started = Date.now();
    while (shotsRef.current.length < takenRef.current && Date.now() - started < FINISH_WAIT_MS) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    onDone(shotsRef.current.map(shot => shot.file));
  }

  if (status === 'unavailable') {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-brand-navy px-6 text-center text-on-brand">
        <p className="typo-title-md">L’appareil photo ne s’ouvre pas dans l’appli</p>
        <p className="typo-body max-w-sm">
          Autorise l’appareil photo pour ce site dans les réglages du navigateur, ou utilise celui
          du téléphone (une photo à la fois).
        </p>
        <button type="button" onClick={onNativeCamera} className="btn-press btn-3d typo-label min-h-12 w-full max-w-xs rounded-md bg-brand-blue px-5 text-on-brand">
          Utiliser l’appareil photo du téléphone
        </button>
        <button type="button" onClick={onCancel} className="typo-label min-h-11 px-4 underline">
          Annuler
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-brand-navy text-on-brand">
      {/* Image de la caméra */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
        {flash && <div className="pointer-events-none absolute inset-0 bg-surface opacity-60" aria-hidden="true" />}
        {status === 'starting' && (
          <p className="typo-body absolute inset-0 flex items-center justify-center">Ouverture de l’appareil photo…</p>
        )}

        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fermer l’appareil photo"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-navy/70"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
          <span className="typo-data rounded-full bg-brand-navy/70 px-3 py-1.5" aria-live="polite">
            {already + taken} / {max} photos
          </span>
        </div>
      </div>

      {/* Bas de l'écran : miniatures, déclencheur, Terminer */}
      <div className="flex flex-col gap-3 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="typo-body-sm text-center">
          {full
            ? `${max} photos : c’est le maximum. Touche « Terminer ».`
            : 'Appuie pour une photo, garde le doigt appuyé pour une rafale.'}
        </p>

        <div className="grid grid-cols-3 items-center">
          <div className="flex gap-1 overflow-hidden">
            {shots.slice(-3).map(shot => (
              // eslint-disable-next-line @next/next/no-img-element -- URL blob locale, next/image ne gère pas blob:
              <img key={shot.url} src={shot.url} alt="" className="h-12 w-12 shrink-0 rounded-sm object-cover" />
            ))}
          </div>

          <button
            type="button"
            aria-label="Prendre une photo"
            disabled={status !== 'ready' || full}
            onPointerDown={startBurst}
            onPointerUp={stopBurst}
            onPointerLeave={stopBurst}
            onPointerCancel={stopBurst}
            onContextMenu={event => event.preventDefault()}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (status === 'ready' && !full) capture();
              }
            }}
            className="mx-auto h-20 w-20 touch-none select-none rounded-full border-4 border-on-brand bg-surface transition-transform active:scale-90 disabled:opacity-40"
          />

          <button
            type="button"
            onClick={finish}
            disabled={taken === 0}
            className="typo-label ml-auto min-h-11 rounded-md bg-brand-blue px-4 text-on-brand disabled:opacity-40"
          >
            Terminer{taken > 0 ? ` (${taken})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
