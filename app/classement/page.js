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
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { capturePoints } from '@/lib/points';
import { selectCaptures } from '@/lib/captures';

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
          <Podium rows={podium} myName={myName} />
          {others.length > 0 && <RankList rows={others} myName={myName} />}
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

// Couleurs de médaille reprises des niveaux de rareté (or, argent, bronze),
// selon le rang (deux joueurs à égalité ont la même médaille)
const MEDALS = {
  1: 'bg-rarity-or-soft text-rarity-or',
  2: 'bg-rarity-argent-soft text-rarity-argent',
  3: 'bg-rarity-bronze-soft text-rarity-bronze',
};

// Place de chaque marche : 2e à gauche, 1er au milieu (plus haut), 3e à droite
const STEPS = [
  { order: 'order-2', height: 'pt-6' },
  { order: 'order-1', height: 'pt-3' },
  { order: 'order-3', height: 'pt-3' },
];

function Podium({ rows, myName }) {
  return (
    <ol aria-label="Podium" className="grid grid-cols-3 items-end gap-3">
      {rows.map((row, index) => {
        const mine = row.username.toLowerCase() === myName;
        return (
          <li
            key={row.username}
            className={`${STEPS[index].order} ${STEPS[index].height} flex min-w-0 flex-col items-center gap-1.5
                        rounded-lg border px-2 pb-3.5 text-center
                        ${mine ? 'border-brand-blue bg-brand-blue-soft' : 'border-line bg-surface-raised'}`}
          >
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full font-display text-xl font-bold
                          ${MEDALS[row.rank] ?? 'bg-brand-blue-soft text-brand-blue'}`}
            >
              {row.rank}
              <span className="sr-only">{row.rank === 1 ? 'er' : 'e'}</span>
            </span>
            <Avatar avatar={row.avatar} username={row.username} size={40} />
            <span className="typo-item-title w-full truncate text-ink">{row.username}</span>
            {mine && <span className="typo-data text-brand-blue-strong">Toi</span>}
            <span className="font-mono text-sm font-bold text-reward-text">{pointsText(row.score)}</span>
            <span className="typo-data text-ink-muted">{seenText(row.seen_count)}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ─── Liste (4e à 20e ligne) ──────────────────────────────────────────────────

function RankList({ rows, myName }) {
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
            <Avatar avatar={row.avatar} username={row.username} size={40} />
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
