/**
 * app/classement/page.js — classement des chasseurs d'avions
 *
 * Réservé aux utilisateurs connectés (avec un pseudo). Les données viennent
 * de la fonction SQL get_leaderboard() (migration 003) : pseudo, nombre
 * d'avions vus en vrai et score, déjà triés. Elle est appelée avec la session
 * de l'utilisateur (jamais la clé service_role).
 *
 * L'écran :
 *   1. invitation à scanner un premier avion, si l'utilisateur n'en a aucun ;
 *   2. podium des 3 premiers ;
 *   3. liste jusqu'à la 20e ligne, la ligne de l'utilisateur surlignée ;
 *   4. encadré « Toi : 34e · 150 pts » si l'utilisateur n'est pas dans le top 20.
 *
 * Avatars : chacun voit l'avatar des autres ; sur SA ligne, l'utilisateur voit
 * sa photo de profil s'il en a une (jamais montrée aux autres joueurs).
 *
 * Égalités : les joueurs à égalité de score partagent le même rang
 * (1, 2, 2, 4), sans changer l'ordre renvoyé par get_leaderboard().
 */

import { Suspense } from 'react';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import { connection } from 'next/server';
import SkyBackground from '@/components/SkyBackground';
import BackButton from '@/components/BackButton';
import { CameraIcon } from '@/components/icons';
import { requireProfile, getMyProfilePhotoUrl } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { capturePoints } from '@/lib/points';
import { selectCaptures } from '@/lib/captures';
import { OR_VIF, ARGENT, CUIVRE, PODIUM_TINTS } from '@/lib/metaux';

export const metadata = {
  title: 'Classement — Flight Hunter',
};

// Lignes demandées à get_leaderboard() (100 au maximum) et lignes affichées
const MAX_ROWS = 100;
const SHOWN_ROWS = 20;

const numberFr = new Intl.NumberFormat('fr-FR');

export default function ClassementPage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:max-w-3xl lg:pt-8">
      <SkyBackground />

      <BackButton />

      <header className="flex flex-col gap-0.5 pb-4.5">
        <h1 className="typo-title-lg text-ink">Classement</h1>
        <p className="typo-body-sm text-ink-muted">Les points des avions vus en vrai</p>
      </header>

      <Suspense fallback={<p className="typo-body text-ink-muted">Chargement du classement…</p>}>
        <ClassementContent />
      </Suspense>
    </main>
  );
}

async function ClassementContent() {
  // Calculé à chaque visite (lecture de la session et des cookies)
  await connection();
  // Chaque page vérifie elle-même la session (le proxy n'est qu'une première
  // barrière). Compte sans pseudo → « Choisis ton pseudo ».
  const { profile } = await requireProfile('/classement');

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_leaderboard', { max_rows: MAX_ROWS });
  if (error) throw new Error(`Lecture du classement impossible : ${error.message}`);

  const rows = withRanks(data ?? []);

  // Ma photo de profil : affichée sur MA ligne seulement, et seulement à moi
  // (adresse signée 1 h). Les autres joueurs voient mon avatar, jamais ma photo.
  const myPhotoUrl = await getMyProfilePhotoUrl();

  // Ma ligne : pseudo comparé sans tenir compte des majuscules (il est
  // unique ainsi en base, index profiles_username_unique)
  const myName = profile.username.toLowerCase();
  const myIndex = rows.findIndex(row => row.username.toLowerCase() === myName);

  let me;
  if (myIndex !== -1) {
    me = { ...rows[myIndex], shown: myIndex < SHOWN_ROWS };
  } else if (rows.length < MAX_ROWS) {
    // Liste complète et je n'y suis pas : aucun avion vu en vrai
    me = { unranked: true };
  } else {
    // Liste coupée à 100 lignes : je suis peut-être plus loin
    me = await myScoreOutsideList(supabase);
  }

  const podium = rows.slice(0, 3);
  const others = rows.slice(3, SHOWN_ROWS);

  return (
    <div className="flex flex-col gap-4.5">
      {me.unranked && <FirstScanInvite />}

      {rows.length === 0 ? (
        <p className="typo-body rounded-lg border border-line bg-surface-raised p-4 text-ink-muted">
          Personne n’est encore classé. Le premier avion vu en vrai ouvre le classement.
        </p>
      ) : (
        <>
          <Podium rows={podium} myName={myName} myPhotoUrl={myPhotoUrl} />
          {others.length > 0 && <RankList rows={others} myName={myName} myPhotoUrl={myPhotoUrl} />}
        </>
      )}

      {!me.shown && <MyPosition me={me} />}
    </div>
  );
}

/**
 * Ajoute le rang à chaque ligne, dans l'ordre de get_leaderboard() :
 * même score que la ligne d'avant → même rang (1, 2, 2, 4).
 */
function withRanks(rows) {
  let rank = 0;
  return rows.map((row, index) => {
    if (index === 0 || row.score !== rows[index - 1].score) rank = index + 1;
    return { ...row, rank };
  });
}

/**
 * Cas rare : plus de 100 joueurs classés et je ne suis pas dans la liste.
 * Mon score se calcule comme dans le Hangar, à partir de mes avions vus en
 * vrai encore visibles dans le catalogue (même règle que get_leaderboard).
 */
async function myScoreOutsideList(supabase) {
  const { data, error } = await selectCaptures(columns =>
    supabase.from('captures').select(`${columns}, aircraft(rarity)`).eq('status', 'seen'),
  );
  if (error) throw new Error(`Lecture du Hangar impossible : ${error.message}`);

  // Un avion masqué n'est pas lisible (RLS) : aircraft vaut alors null
  const seen = (data ?? []).filter(capture => capture.aircraft);
  if (seen.length === 0) return { unranked: true };

  // Même règle que get_leaderboard : rien pour un avion choisi hors des candidats
  const score = seen.reduce((total, capture) => total + capturePoints(capture, capture.aircraft.rarity), 0);
  return { beyond: true, score };
}

/** « 1er », « 2e », « 12e » */
function ordinal(rank) {
  return rank === 1 ? '1er' : `${rank}e`;
}

function pointsText(score) {
  return `${numberFr.format(score)} pts`;
}

function seenText(count) {
  return `${count} avion${count > 1 ? 's' : ''}`;
}

// ─── Invitation à scanner ────────────────────────────────────────────────────

function FirstScanInvite() {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4">
      <div className="flex flex-col gap-1">
        <h2 className="typo-title-md text-ink">Entre dans le classement</h2>
        <p className="typo-body text-ink-muted">
          Photographie ton premier avion : chaque avion vu en vrai te rapporte des points.
        </p>
      </div>
      <Link
        href="/photo"
        className="typo-label flex h-13.5 w-full items-center justify-center gap-2 rounded-md bg-brand-blue
                   px-5 text-on-brand active:bg-brand-blue-strong btn-3d btn-shine"
      >
        <CameraIcon className="h-5 w-5" />
        Scanner mon premier avion
      </Link>
    </section>
  );
}

// ─── Podium ──────────────────────────────────────────────────────────────────

// Médaille de chaque rang (deux joueurs à égalité ont la même) : cadre et
// pastille en métal (lib/metaux.js : or plus jaune et bronze plus cuivré que sur la carte à
// collectionner, pour bien les distinguer côte à côte),
// fond clair de la même couleur ; chiffre foncé, blanc sur le bronze (plus sombre)
const MEDALS = {
  1: { metal: OR_VIF, tint: PODIUM_TINTS.or,     text: 'text-rarity-or',     number: 'text-ink' },
  2: { metal: ARGENT, tint: PODIUM_TINTS.argent, text: 'text-rarity-argent', number: 'text-ink' },
  3: { metal: CUIVRE, tint: PODIUM_TINTS.cuivre, text: 'text-rarity-bronze', number: 'text-on-brand' },
};

// Place de chaque marche : 2e à gauche, 1er au milieu (plus haut), 3e à droite.
// shine : décalage du reflet, pour que les trois cartes ne brillent pas ensemble
const STEPS = [
  { order: 'order-2', height: 'pt-8', shine: '0s' },
  { order: 'order-1', height: 'pt-3', shine: '1.2s' },
  { order: 'order-3', height: 'pt-3', shine: '2.4s' },
];

function Podium({ rows, myName, myPhotoUrl }) {
  return (
    <ol aria-label="Podium" className="grid grid-cols-3 items-end gap-3">
      {rows.map((row, index) => {
        const mine = row.username.toLowerCase() === myName;
        const medal = MEDALS[row.rank] ?? MEDALS[3];
        return (
          // Cadre en métal : le fond dégradé dépasse de 3 px autour de la carte
          <li
            key={row.username}
            className={`${STEPS[index].order} min-w-0 rounded-[22px] p-[3px]
                        ${mine ? 'ring-2 ring-brand-blue ring-offset-2 ring-offset-surface' : ''}`}
            style={{ backgroundImage: medal.metal }}
          >
            <div
              className={`podium-shine relative flex flex-col items-center gap-1.5 rounded-[19px] px-2 pb-3.5
                          text-center ${STEPS[index].height}`}
              style={{ '--shine-delay': STEPS[index].shine, backgroundColor: medal.tint }}
            >
              {row.rank === 1 && <Sparkles />}

              {row.rank === 1 && <CrownIcon className={`relative h-5 w-5 ${medal.text}`} />}
              <span
                className={`relative flex h-10 w-10 items-center justify-center rounded-full font-display text-xl font-bold
                            ${medal.number} shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]`}
                style={{ backgroundImage: medal.metal }}
              >
                {row.rank}
                <span className="sr-only">{row.rank === 1 ? 'er' : 'e'}</span>
              </span>
              <span className="relative">
                {/* Image de fond : couronne de laurier pâle autour de l'avatar */}
                <Laurel className={`pointer-events-none absolute top-[38%] left-1/2 h-[84px] w-[84px] -translate-1/2 opacity-30 ${medal.text}`} />
                <Avatar photoUrl={mine ? myPhotoUrl : null} avatar={row.avatar} username={row.username} size={40} />
              </span>
              <span className={`relative typo-item-title w-full truncate ${medal.text}`}>{row.username}</span>
              {mine && <span className="relative typo-data text-brand-blue-strong">Toi</span>}
              <span className="relative font-mono text-sm font-bold text-reward-text">{pointsText(row.score)}</span>
              <span className="relative typo-data text-ink-muted">{seenText(row.seen_count)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Couronne (Lucide « crown »), au-dessus du 1er. */
function CrownIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
         strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z" />
      <path d="M5 21h14" />
    </svg>
  );
}

// Feuilles d'une branche de laurier : 7 feuilles le long d'un arc de cercle,
// du bas vers le haut, côté gauche (angles en degrés, calculées une fois)
const LAUREL_LEAVES = Array.from({ length: 7 }, (_, i) => {
  const theta = ((250 - i * 19) * Math.PI) / 180;
  const x = 50 + 36 * Math.cos(theta);
  const y = 52 - 36 * Math.sin(theta);
  // La feuille suit l'arc (tangente) et penche un peu vers l'extérieur
  const tangent = (Math.atan2(Math.cos(theta), Math.sin(theta)) * 180) / Math.PI;
  return { x: x.toFixed(1), y: y.toFixed(1), rotate: (tangent - 90 - 30).toFixed(0) };
});

/** Couronne de laurier dessinée (deux branches symétriques), décor de fond. */
function Laurel({ className }) {
  const branch = LAUREL_LEAVES.map((leaf, i) => (
    <ellipse key={i} cx={leaf.x} cy={leaf.y} rx="4" ry="9" transform={`rotate(${leaf.rotate} ${leaf.x} ${leaf.y})`} />
  ));
  return (
    <svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true" className={className}>
      <g>{branch}</g>
      <g transform="translate(100 0) scale(-1 1)">{branch}</g>
    </svg>
  );
}

/** Trois petites étoiles qui scintillent autour du 1er (rien si moins d'animations). */
function Sparkles() {
  const stars = [
    { pos: 'top-3 left-3', size: 'h-3 w-3', delay: '0s' },
    { pos: 'top-8 right-3', size: 'h-2.5 w-2.5', delay: '0.7s' },
    { pos: 'top-20 left-4', size: 'h-2 w-2', delay: '1.4s' },
  ];
  return stars.map(star => (
    <svg
      key={star.pos}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`pointer-events-none absolute ${star.pos} ${star.size} text-reward motion-safe:animate-twinkle`}
      style={{ animationDelay: star.delay }}
    >
      <path fill="currentColor" d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z" />
    </svg>
  ));
}

// ─── Liste (4e à 20e ligne) ──────────────────────────────────────────────────

function RankList({ rows, myName, myPhotoUrl }) {
  return (
    <ol aria-label="Suite du classement" className="flex flex-col gap-2">
      {rows.map(row => {
        const mine = row.username.toLowerCase() === myName;
        return (
          <li
            key={row.username}
            aria-current={mine ? 'true' : undefined}
            className={`flex min-h-14 items-center gap-3 rounded-md border px-3.5 py-2.5
                        ${mine ? 'border-brand-blue bg-brand-blue-soft' : 'border-line bg-surface-raised'}`}
          >
            <span className="w-9 shrink-0 font-mono text-sm font-bold text-ink-muted">{ordinal(row.rank)}</span>
            <Avatar photoUrl={mine ? myPhotoUrl : null} avatar={row.avatar} username={row.username} size={40} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="typo-item-title truncate text-ink">
                {row.username}
                {mine && <span className="typo-data ml-2 text-brand-blue-strong">Toi</span>}
              </span>
              <span className="typo-data text-ink-muted">{seenText(row.seen_count)}</span>
            </span>
            <span className="shrink-0 font-mono text-sm font-bold text-reward-text">{pointsText(row.score)}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ─── Ma position, si je ne suis pas dans le top 20 ───────────────────────────

function MyPosition({ me }) {
  let text;
  if (me.unranked) text = 'pas encore classé';
  else if (me.beyond) text = `après la ${MAX_ROWS}e place · ${pointsText(me.score)}`;
  else text = `${ordinal(me.rank)} · ${pointsText(me.score)}`;

  return (
    <p className="typo-item-title rounded-lg bg-brand-navy px-4 py-3.5 text-on-brand">
      Toi : {text}
    </p>
  );
}
