/**
 * lib/okr.js — objectifs (OKR) de l'espace admin
 *
 * Un seul endroit pour les objectifs, leurs résultats clés et leurs cibles.
 * Les cibles sont des propositions du 09/12/2026, à valider en équipe : on
 * les change ici, l'écran /admin suit.
 *
 * Chaque résultat clé lit un chiffre dans la réponse de get_admin_stats()
 * (migration 013) :
 *   - direction 'min' : atteint quand la valeur est AU MOINS la cible ;
 *   - direction 'max' : atteint quand la valeur est AU PLUS la cible.
 * Valeur inconnue (null) : « pas encore de donnée ».
 */

/** Part (en %) de `part` dans `total`, null si total vaut 0. */
export function percent(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : null;
}

const funnelCount = (stats, step) => stats.funnel.find(item => item.step === step)?.count ?? 0;

export const OKRS = [
  {
    objective: 'Prouver que l’identification est fiable',
    keyResults: [
      {
        label: 'Avions corrigés par l’utilisateur',
        value: s => percent(s.identification.corrected, s.identification.saved_with_gemini),
        target: 20,
        unit: '%',
        direction: 'max',
      },
      {
        label: 'Confiance moyenne de Gemini',
        value: s => s.identification.avg_confidence_pct,
        target: 70,
        unit: '%',
        direction: 'min',
      },
    ],
  },
  {
    objective: 'Faire revenir les chasseurs',
    keyResults: [
      {
        label: 'Comptes actifs sur 7 jours',
        value: s => s.accounts.active_7d,
        target: 10,
        unit: '',
        direction: 'min',
      },
      {
        label: 'Comptes avec 3 avions ou plus',
        value: s => funnelCount(s, 'three_seen'),
        target: 15,
        unit: '',
        direction: 'min',
      },
    ],
  },
  {
    objective: 'Faire grandir la communauté',
    keyResults: [
      {
        label: 'Comptes créés',
        value: s => s.accounts.total,
        target: 50,
        unit: '',
        direction: 'min',
      },
      {
        label: 'Avions différents vus en vrai',
        value: s => s.captures.distinct_aircraft,
        target: 40,
        unit: '',
        direction: 'min',
      },
    ],
  },
];

/**
 * Avancement d'un résultat clé, de 0 à 1 (barre de progression), et atteint ou non.
 * @returns {{ value: number|null, progress: number, reached: boolean }}
 */
export function keyResultProgress(kr, stats) {
  const value = kr.value(stats);
  if (value === null || value === undefined) return { value: null, progress: 0, reached: false };
  if (kr.direction === 'max') {
    const reached = value <= kr.target;
    // Sous la cible = réussi ; au-dessus, la barre diminue jusqu'au double de la cible
    const progress = reached ? 1 : Math.max(0, 1 - (value - kr.target) / kr.target);
    return { value, progress, reached };
  }
  return { value, progress: Math.min(1, value / kr.target), reached: value >= kr.target };
}
