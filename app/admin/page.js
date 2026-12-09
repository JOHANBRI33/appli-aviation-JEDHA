/**
 * app/admin/page.js — espace admin (Server Component)
 *
 * Réservé aux administrateurs (table public.admins, migration 013) : les
 * 4 membres de l'équipe. Pour un autre compte, la page n'existe pas (404).
 *
 * Tous les chiffres viennent de la fonction SQL get_admin_stats(), appelée
 * avec la session de l'utilisateur (jamais la clé service_role) ; elle refuse
 * un compte qui n'est pas administrateur et ne renvoie que des totaux
 * (aucun pseudo, aucun email).
 *
 * L'écran :
 *   1. KPI : comptes, activité, avions vus, photos, identification ;
 *   2. funnel : compte créé → 1er avion au Hangar → 3 avions → 10 avions ;
 *   3. activité des 14 derniers jours ;
 *   4. OKR (objectifs et cibles dans lib/okr.js).
 *
 * Version simple du 09/12/2026 : calculée à partir des tables existantes.
 * Les visiteurs sans compte (visites, photos analysées sans compte) seront
 * mesurés plus tard par une table d'événements anonymes.
 */

import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import BackButton from '@/components/BackButton';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { OKRS, keyResultProgress, percent } from '@/lib/okr';

export const metadata = { title: 'Espace admin — Flight Hunter' };

const numberFr = new Intl.NumberFormat('fr-FR');
const dayFr = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const dateTimeFr = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Paris' });

const FUNNEL_LABELS = {
  accounts: 'Comptes créés',
  first_seen: '1er avion au Hangar',
  three_seen: '3 avions ou plus',
  ten_seen: '10 avions ou plus',
};

const LEVEL_LABELS = { categorie: 'Catégorie', famille: 'Famille', modele: 'Modèle', appareil: 'Appareil' };

export default function AdminPage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col bg-surface px-6 pt-3 pb-10 lg:max-w-4xl lg:pt-8">
      <BackButton />
      <header className="flex flex-col gap-0.5 pb-5">
        <h1 className="typo-title-lg text-ink">Espace admin</h1>
        <p className="typo-body-sm text-ink-muted">Indicateurs, funnel et objectifs de Flight Hunter</p>
      </header>

      <Suspense fallback={<p className="typo-body text-ink-muted">Calcul des indicateurs…</p>}>
        <AdminContent />
      </Suspense>
    </main>
  );
}

async function AdminContent() {
  await connection();
  await requireProfile('/admin');

  const supabase = await createClient();
  const { data: isAdmin, error: adminError } = await supabase.rpc('is_admin');
  // Pas administrateur, ou migration 013 pas encore exécutée : la page n'existe pas
  if (adminError || !isAdmin) notFound();

  const { data: stats, error } = await supabase.rpc('get_admin_stats');
  if (error) throw new Error(`Lecture des indicateurs impossible : ${error.message}`);

  const { accounts, captures, identification } = stats;
  const correctionRate = percent(identification.corrected, identification.saved_with_gemini);

  return (
    <div className="flex flex-col gap-6">
      <p className="typo-data text-ink-muted">Calculé le {dateTimeFr.format(new Date(stats.generated_at))}</p>

      {/* 1. KPI */}
      <section aria-labelledby="kpi" className="flex flex-col gap-3">
        <h2 id="kpi" className="typo-title-md text-ink">Indicateurs clés</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Comptes" value={accounts.total} detail={`+${accounts.new_7d} en 7 jours`} />
          <Kpi label="Actifs sur 7 jours" value={accounts.active_7d} detail="au moins 1 avion vu" />
          <Kpi label="Avions vus en vrai" value={captures.seen_total} detail={`+${captures.seen_7d} en 7 jours`} />
          <Kpi label="Avions différents" value={captures.distinct_aircraft} detail={`${captures.collection_total} en collection`} />
          <Kpi label="Analyses sur 24 h" value={identification.analyses_24h} detail="avec ou sans compte" />
          <Kpi label="Photos stockées" value={captures.photos_total} detail="galeries du Hangar" />
          <Kpi
            label="Corrigés par l’utilisateur"
            value={correctionRate === null ? '—' : `${correctionRate} %`}
            detail={`${identification.corrected} sur ${identification.saved_with_gemini}`}
          />
          <Kpi
            label="Confiance moyenne"
            value={identification.avg_confidence_pct === null ? '—' : `${identification.avg_confidence_pct} %`}
            detail="annoncée par Gemini"
          />
        </div>
        <p className="typo-body-sm text-ink-muted">
          {identification.zero_points} avion(s) gardé(s) sans points (choisis hors des candidats) ·{' '}
          {identification.catalogue_to_review} avion(s) ajouté(s) au catalogue à relire.
        </p>
        <Levels levels={identification.levels} />
      </section>

      {/* 2. Funnel */}
      <Funnel steps={stats.funnel} />

      {/* 3. Activité des 14 derniers jours */}
      <Daily days={stats.daily} />

      {/* 4. OKR */}
      <section aria-labelledby="okr" className="flex flex-col gap-3">
        <h2 id="okr" className="typo-title-md text-ink">Objectifs (OKR)</h2>
        <p className="typo-body-sm text-ink-muted">Cibles proposées le 9 décembre, à valider en équipe (lib/okr.js).</p>
        {OKRS.map(okr => (
          <div key={okr.objective} className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4">
            <p className="typo-item-title text-ink">{okr.objective}</p>
            {okr.keyResults.map(kr => {
              const { value, progress, reached } = keyResultProgress(kr, stats);
              return (
                <div key={kr.label} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="typo-body-sm text-ink">{kr.label}</span>
                    <span className="typo-data shrink-0 text-ink-muted">
                      {value === null ? 'pas encore de donnée' : `${numberFr.format(value)}${kr.unit ? ` ${kr.unit}` : ''}`}
                      {' '}/ {kr.direction === 'max' ? '≤' : ''} {kr.target}{kr.unit ? ` ${kr.unit}` : ''}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <div
                      className={`h-full rounded-full ${reached ? 'bg-success' : 'bg-brand-blue'}`}
                      style={{ width: `${Math.round(progress * 100)}%` }}
                    />
                  </div>
                  <span className={`typo-data ${reached ? 'text-success' : 'text-ink-muted'}`}>
                    {reached ? 'Atteint' : 'En cours'}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </section>

      <p className="typo-body-sm text-ink-muted">
        À venir : la mesure d’audience (visites, photos analysées sans compte, création de compte) par
        une table d’événements anonymes, pour compléter le funnel en amont.
      </p>
    </div>
  );
}

function Kpi({ label, value, detail }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-line bg-surface-raised p-4">
      <span className="typo-data text-ink-muted">{label}</span>
      <span className="typo-stat text-ink">{typeof value === 'number' ? numberFr.format(value) : value}</span>
      <span className="typo-body-sm text-ink-muted">{detail}</span>
    </div>
  );
}

function Levels({ levels }) {
  const entries = Object.entries(levels ?? {});
  if (entries.length === 0) return null;
  return (
    <p className="typo-body-sm text-ink-muted">
      Niveau atteint par Gemini :{' '}
      {entries.map(([level, count]) => `${LEVEL_LABELS[level] ?? level} ${count}`).join(' · ')}
    </p>
  );
}

function Funnel({ steps }) {
  const first = steps[0]?.count || 0;
  return (
    <section aria-labelledby="funnel" className="flex flex-col gap-3">
      <h2 id="funnel" className="typo-title-md text-ink">Funnel des joueurs</h2>
      <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface-raised p-4">
        {steps.map((step, index) => {
          const share = first > 0 ? step.count / first : 0;
          const fromPrevious = index > 0 ? percent(step.count, steps[index - 1].count) : null;
          return (
            <div key={step.step} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="typo-body-sm text-ink">{FUNNEL_LABELS[step.step] ?? step.step}</span>
                <span className="typo-data text-ink-muted">
                  {numberFr.format(step.count)}
                  {fromPrevious !== null && ` · ${fromPrevious} % de l’étape d’avant`}
                </span>
              </div>
              <div className="h-6 overflow-hidden rounded-sm bg-brand-blue-soft" aria-hidden="true">
                <div className="h-full rounded-sm bg-brand-blue" style={{ width: `${Math.max(2, Math.round(share * 100))}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Daily({ days }) {
  const list = days ?? [];
  const max = Math.max(1, ...list.map(day => day.seen));
  return (
    <section aria-labelledby="daily" className="flex flex-col gap-3">
      <h2 id="daily" className="typo-title-md text-ink">Avions vus en vrai, 14 derniers jours</h2>
      <div className="flex h-40 items-end gap-1 rounded-lg border border-line bg-surface-raised p-4">
        {list.map(day => (
          <div key={day.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="typo-data text-ink-muted">{day.seen || ''}</span>
            <div
              className="w-full rounded-t-sm bg-brand-blue"
              style={{ height: `${Math.round((day.seen / max) * 100)}%`, minHeight: day.seen ? 4 : 1 }}
              title={`${dayFr.format(new Date(day.day))} : ${day.seen} avion(s), ${day.accounts} compte(s) créé(s)`}
            />
          </div>
        ))}
      </div>
      {list.length > 0 && (
        <p className="typo-data flex justify-between text-ink-muted">
          <span>{dayFr.format(new Date(list[0].day))}</span>
          <span>{dayFr.format(new Date(list.at(-1).day))}</span>
        </p>
      )}
    </section>
  );
}
