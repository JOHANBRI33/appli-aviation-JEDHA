-- 013_admin.sql — espace admin : administrateurs, KPI et funnel
--
-- Décision d'équipe du 09/12/2026 : un écran /admin réservé aux 4 membres du
-- projet, avec des KPI, des OKR et un funnel, calculés à partir des tables
-- existantes (version simple avant le gel ; la mesure d'audience par une table
-- d'événements anonymes viendra après la soutenance).
--
-- - public.admins : la liste des administrateurs (identifiant du compte).
--   Aucun droit pour anon / authenticated : on la remplit dans l'éditeur SQL.
-- - public.is_admin() : l'appelant est-il administrateur ? (vrai / faux)
-- - public.get_admin_stats() : tous les chiffres de l'écran en un seul JSON.
--   Refusée si l'appelant n'est pas administrateur. Elle ne renvoie QUE des
--   totaux : aucun pseudo, aucun email, aucun identifiant de compte.
--
-- Fonctions SECURITY DEFINER : elles lisent les tables (identify_usage
-- comprise) sans ouvrir de droit de lecture aux comptes. Appelées avec la
-- session de l'utilisateur, jamais avec la clé service_role.
--
-- À exécuter dans l'éditeur SQL de Supabase, après 011 et 012.
-- (L'anti-triche noté « migration 013 » dans CLAUDE.md devient la 014.)

BEGIN;

-- ── Administrateurs ──────────────────────────────────────────────────────────
CREATE TABLE public.admins (
  user_id    uuid        PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;      -- aucune politique : personne ne lit ni n'écrit
REVOKE ALL ON public.admins FROM anon, authenticated;

-- ── L'appelant est-il administrateur ? ───────────────────────────────────────
CREATE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = (SELECT auth.uid()));
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM public, anon;
GRANT  EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ── Chiffres de l'écran admin ────────────────────────────────────────────────
-- Les points suivent la même règle que get_leaderboard (migration 011) :
-- un avion choisi hors des candidats de Gemini rapporte 0 point.
CREATE FUNCTION public.get_admin_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Réservé aux administrateurs' USING ERRCODE = '42501';
  END IF;

  WITH
  seen AS (
    SELECT c.* FROM public.captures c WHERE c.status = 'seen'
  ),
  per_user AS (
    SELECT p.id, count(s.id) AS seen_count
    FROM public.profiles p
    LEFT JOIN seen s ON s.user_id = p.id
    GROUP BY p.id
  ),
  identified AS (                       -- captures enregistrées avec les infos de Gemini (après 011)
    SELECT * FROM seen WHERE proposed_aircraft_ids IS NOT NULL
  ),
  days AS (
    SELECT generate_series(current_date - 13, current_date, interval '1 day')::date AS day
  )
  SELECT jsonb_build_object(
    'generated_at', now(),

    'accounts', jsonb_build_object(
      'total',        (SELECT count(*) FROM public.profiles),
      'new_7d',       (SELECT count(*) FROM public.profiles WHERE created_at >= now() - interval '7 days'),
      'new_30d',      (SELECT count(*) FROM public.profiles WHERE created_at >= now() - interval '30 days'),
      'active_7d',    (SELECT count(DISTINCT user_id) FROM seen WHERE seen_at >= now() - interval '7 days')
    ),

    'captures', jsonb_build_object(
      'seen_total',       (SELECT count(*) FROM seen),
      'seen_7d',          (SELECT count(*) FROM seen WHERE seen_at >= now() - interval '7 days'),
      'collection_total', (SELECT count(*) FROM public.captures WHERE status = 'collection'),
      'distinct_aircraft',(SELECT count(DISTINCT aircraft_id) FROM seen),
      'photos_total',     (SELECT count(*) FROM public.capture_photos)
    ),

    'identification', jsonb_build_object(
      'analyses_24h',       (SELECT count(*) FROM public.identify_usage
                             WHERE created_at >= now() - interval '24 hours'),
      'saved_with_gemini',  (SELECT count(*) FROM identified),
      'corrected',          (SELECT count(*) FROM identified
                             WHERE proposed_aircraft_id IS DISTINCT FROM aircraft_id),
      'zero_points',        (SELECT count(*) FROM identified
                             WHERE NOT (aircraft_id = ANY (proposed_aircraft_ids))),
      'avg_confidence_pct', (SELECT round(avg(confidence) * 100) FROM identified WHERE confidence IS NOT NULL),
      'levels',             (SELECT coalesce(jsonb_object_agg(identification_level, n), '{}'::jsonb)
                             FROM (SELECT identification_level, count(*) AS n FROM identified
                                   WHERE identification_level IS NOT NULL
                                   GROUP BY identification_level) l),
      'catalogue_to_review',(SELECT count(*) FROM public.aircraft WHERE verified = false AND visible)
    ),

    'funnel', jsonb_build_array(
      jsonb_build_object('step', 'accounts',   'count', (SELECT count(*) FROM per_user)),
      jsonb_build_object('step', 'first_seen', 'count', (SELECT count(*) FROM per_user WHERE seen_count >= 1)),
      jsonb_build_object('step', 'three_seen', 'count', (SELECT count(*) FROM per_user WHERE seen_count >= 3)),
      jsonb_build_object('step', 'ten_seen',   'count', (SELECT count(*) FROM per_user WHERE seen_count >= 10))
    ),

    'daily', (
      SELECT jsonb_agg(jsonb_build_object(
               'day', d.day,
               'seen', (SELECT count(*) FROM seen s WHERE s.seen_at::date = d.day),
               'accounts', (SELECT count(*) FROM public.profiles p WHERE p.created_at::date = d.day)
             ) ORDER BY d.day)
      FROM days d
    )
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_admin_stats() FROM public, anon;
GRANT  EXECUTE ON FUNCTION public.get_admin_stats() TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ── Ajouter les administrateurs (à lancer APRÈS la migration) ────────────────
-- Remplacer les pseudos si besoin ; la requête n'ajoute que les comptes qui
-- existent et affiche ceux qui ont été trouvés.
--
-- INSERT INTO public.admins (user_id)
-- SELECT id FROM public.profiles
-- WHERE lower(username) IN ('jojo33', 'alex', 'fred', 'tatiana')
-- ON CONFLICT DO NOTHING;
--
-- SELECT p.username FROM public.admins a JOIN public.profiles p ON p.id = a.user_id;
