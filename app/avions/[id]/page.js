/**
 * app/avions/[id]/page.js — Server Component
 *
 * Fiche d'un avion du catalogue : /avions/rafale, /avions/a320…
 * Le contenu vient de la table `aircraft` (lecture publique, RLS).
 *
 * Le catalogue change rarement : la lecture est mise en cache une heure
 * ('use cache' + cacheLife) avec un client Supabase sans cookies, car la
 * table est publique et un cache ne peut pas dépendre de la session.
 *
 * Bas de fiche selon l'origine : ?depuis=hangar → écran 09 « Ma prise de vue »,
 * lu dans la capture de l'utilisateur connecté (lib/captures.js), avec sa
 * photo (adresse signée 1 h) et le bouton « Retirer de mon Hangar ».
 * Sinon : « Déjà dans ton Hangar » si l'avion y est, ou un lien vers le
 * Scanner (plus de collection sans photo depuis la migration 016).
 */

import { Suspense } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { cacheLife } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import AircraftSheet from '@/components/AircraftSheet';
import { PlaneIcon } from '@/components/icons';
import Link from 'next/link';
import RemoveCaptureButton from '@/components/RemoveCaptureButton';
import { capturePoints, earnsPoints, pointsForRarity } from '@/lib/points';
import { getCurrentUser } from '@/lib/auth';
import { getCapturePhotos, getMyCapture, seenDateFr, signPhotoUrls } from '@/lib/captures';
import CapturePhotos from '@/components/CapturePhotos';
import CopiloteChat from '@/components/CopiloteChat';

const FICHE_COLUMNS = [
  'id', 'name', 'manufacturer', 'category', 'description',
  'first_flight', 'max_speed_kmh', 'length_m', 'wingspan_m',
  'units_built', 'rarity',
  'image_url', 'image_author', 'image_license',
  'image_license_url', 'image_source_url', 'wikipedia_url',
].join(', ');

/** Fiche d'un avion visible, ou null s'il n'existe pas. */
async function getAircraft(id) {
  'use cache';
  cacheLife('hours');

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const { data, error } = await supabase
    .from('aircraft')
    .select(FICHE_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  // Erreur Supabase : on la remonte (error.js / page d'erreur) plutôt que
  // d'afficher « avion introuvable » à tort
  if (error) throw new Error(`Lecture de la fiche « ${id} » impossible : ${error.message}`);
  return data;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const fiche = await getAircraft(id);
  return { title: `${fiche?.name ?? 'Avion'} — Flight Hunter` };
}

export default function AircraftPage({ params, searchParams }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-surface lg:max-w-3xl">
      <Suspense fallback={<p className="typo-body px-6 py-8 text-ink-muted">Chargement de la fiche…</p>}>
        <AircraftContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AircraftContent({ params, searchParams }) {
  // Calculé à chaque visite (lecture de la session et des cookies)
  await connection();

  const { id } = await params;
  const { depuis } = await searchParams;
  const fiche = await getAircraft(id);
  if (!fiche) notFound();

  // Ouverte depuis le Hangar (écran 09) : retour au Hangar et, si l'avion est
  // dans le Hangar de l'utilisateur connecté, le panneau du bas. La fiche
  // reste publique : sans session, elle s'affiche simplement sans panneau.
  if (depuis === 'hangar') {
    const user = await getCurrentUser();
    const capture = user ? await getMyCapture(id) : null;

    let panel = null;
    if (capture) {
      // Galerie : les photos de l'avion (table photos, migration 016)
      const gallery = await getCapturePhotos(capture.id);
      const urls = await signPhotoUrls([capture.photo_path, ...(gallery ?? []).map(p => p.photo_path)]);
      const photos = gallery?.map(p => ({
        id: p.id,
        url: urls.get(p.photo_path) ?? null,
        isCover: p.photo_path === capture.photo_path,
      })) ?? null;
      panel = <MyCapture capture={capture} photoUrl={urls.get(capture.photo_path) ?? null} photos={photos} fiche={fiche} />;
    }

    return (
      <AircraftSheet fiche={fiche} backHref="/hangar">
        {/* Rien à montrer (visiteur, avion pas dans le Hangar) : pas de panneau du bas.
            Copilote (chatbot n8n) : comptes connectés seulement. */}
        {(panel || user) ? (
          <>
            {panel}
            {user && <CopiloteChat aircraftName={fiche.name} />}
          </>
        ) : null}
      </AircraftSheet>
    );
  }

  // Ouverte depuis ailleurs : « Déjà dans ton Hangar » ou invitation à le photographier
  const user = await getCurrentUser();
  const capture = user ? await getMyCapture(id) : null;

  return (
    <AircraftSheet fiche={fiche} backHref="/">
      <HangarPanel fiche={fiche} capture={capture} />
      {user && <CopiloteChat aircraftName={fiche.name} />}
    </AircraftSheet>
  );
}

/**
 * Bas de fiche publique. Avion déjà dans le Hangar → on le dit, avec un lien
 * vers sa fiche « depuis le Hangar ». Sinon : seule une photo l'y fait entrer
 * (la collection sans photo n'existe plus depuis la migration 016), d'où le
 * lien vers le Scanner (qui demande la connexion à un visiteur).
 */
function HangarPanel({ fiche, capture }) {
  const fichePath = `/avions/${encodeURIComponent(fiche.id)}`;

  if (capture) {
    return (
      <div className="flex w-full items-center justify-between gap-3">
        <p className="typo-item-title text-ink">Déjà dans ton Hangar · vu en vrai</p>
        <Link href={`${fichePath}?depuis=hangar`} className="flex min-h-11 shrink-0 items-center text-sm font-semibold text-brand-blue">
          Voir
        </Link>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center justify-between gap-3">
      <p className="typo-body-sm text-ink-muted">
        Tu le croises ? Prends-le en photo : il rejoint ton Hangar et rapporte {pointsForRarity(fiche.rarity)} pts.
      </p>
      <Link href="/photo?camera=1" className="flex min-h-11 shrink-0 items-center text-sm font-semibold text-brand-blue">
        Scanner
      </Link>
    </div>
  );
}

/**
 * Bas de fiche « depuis le Hangar » (écran 09), avion vu en vrai : la photo
 * de l'utilisateur et sa galerie (couverture, suppression : CapturePhotos), la date du passage en « vu en vrai », le lieu et les
 * points gagnés.
 */
function MyCapture({ capture, photoUrl, photos, fiche }) {
  // 0 si l'avion a été choisi hors des candidats de Gemini (lib/points.js)
  const points = capturePoints(capture, fiche.rarity);
  return (
    <>
      <div className="flex w-full items-center justify-between">
        <h2 className="typo-title-md text-ink">Ma prise de vue</h2>
        {earnsPoints(capture) ? (
          <span className="typo-data rounded-full bg-success-soft px-2.5 py-1.25 text-success">
            +{points} pts gagnés
          </span>
        ) : (
          <span className="typo-data text-ink-muted">Choisi dans le catalogue · 0 pt</span>
        )}
      </div>

      <div className="flex w-full items-center gap-3.5">
        {/* Photo de l'utilisateur (Storage privé, adresse signée valable 1 h) */}
        <div className="flex h-19 w-19 shrink-0 items-center justify-center overflow-hidden rounded-md bg-linear-to-b from-brand-blue to-brand-blue-soft text-on-brand">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- adresse signée Supabase, temporaire : next/image ne doit pas la mettre en cache
            <img src={photoUrl} alt={`Ta photo du ${fiche.name}`} className="h-full w-full object-cover" />
          ) : (
            <PlaneIcon className="h-8.5 w-8.5" strokeWidth={1.5} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-0.75">
          <p className="typo-item-title text-ink">Vu en vrai le {seenDateFr.format(new Date(capture.seen_at))}</p>
          {capture.place && <p className="typo-body-sm text-ink-muted">{capture.place}</p>}
          <p className="typo-credit text-ink-muted">Photo privée · visible par toi seul</p>
        </div>
      </div>

      {/* Plusieurs photos : la galerie, avec couverture et suppression */}
      {photos && photos.length > 1 && (
        <CapturePhotos aircraftId={fiche.id} name={fiche.name} photos={photos} />
      )}

      <RemoveCaptureButton aircraftId={fiche.id} points={points} />
    </>
  );
}
