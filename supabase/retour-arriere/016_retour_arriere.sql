-- 016_retour_arriere.sql — annule la migration 016 (plan de secours)
--
-- Remet la base dans l'état d'après 014 : les tables *_old reprennent leur
-- nom, les anciennes fonctions et vues du chatbot sont remises telles qu'en
-- 008, 011, 013 et 014 (corps recopiés de ces fichiers), et tout ce que la
-- 016 avait créé est supprimé.
--
-- ATTENTION : les photos ajoutées APRÈS la 016 (table photos) sont perdues
-- par ce retour arrière, ainsi que le journal app_events. À n'utiliser que
-- juste après la bascule, si quelque chose ne va pas.
--
-- Pas dans supabase/migrations/ : ce n'est pas une étape normale du schéma.
-- Tout est dans une transaction : si une instruction échoue, rien ne change.

BEGIN;

-- ── 1. Supprimer ce que la 016 a créé ────────────────────────────────────────
DROP VIEW chatbot.user_photos;
DROP VIEW chatbot.user_hangar;
DROP VIEW public.hangar;
DROP TABLE public.photos;            -- son trigger part avec elle
DROP FUNCTION public.photos_limit();
DROP TABLE public.app_events;
ALTER TABLE public.profiles DROP COLUMN is_admin;

-- ── 2. Les anciennes tables reprennent leur nom et leurs droits ──────────────
-- (leurs règles RLS et leurs triggers ont suivi le renommage)
ALTER TABLE public.captures_old       RENAME TO captures;
ALTER TABLE public.capture_photos_old RENAME TO capture_photos;
ALTER TABLE public.admins_old         RENAME TO admins;
ALTER TABLE public.identify_usage_old RENAME TO identify_usage;

-- Droits de 003, 011 et 012 (admins et identify_usage : aucun droit, comme avant)
GRANT SELECT, DELETE ON public.captures TO authenticated;
GRANT INSERT (aircraft_id, status, photo_path, place, confidence) ON public.captures TO authenticated;
GRANT UPDATE (status, photo_path, place, confidence)              ON public.captures TO authenticated;
GRANT INSERT (identification_level, proposed_name, proposed_aircraft_id, proposed_aircraft_ids)
  ON public.captures TO authenticated;
GRANT UPDATE (identification_level, proposed_name, proposed_aircraft_id, proposed_aircraft_ids)
  ON public.captures TO authenticated;
GRANT SELECT, DELETE ON public.capture_photos TO authenticated;
GRANT INSERT (capture_id, photo_path, position) ON public.capture_photos TO authenticated;

-- ── 3. Quota : version de 008 ───────────────────────────────────────────────
create or replace function public.consume_identify_quota(
  p_key_hash   text,
  p_hour_limit integer,
  p_day_limit  integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour        integer;
  v_day         integer;
  v_oldest_hour timestamptz;
  v_oldest_day  timestamptz;
begin
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'empreinte invalide';
  end if;

  -- Une seule analyse comptée à la fois pour une même empreinte : deux
  -- photos envoyées en même temps ne peuvent pas dépasser la limite.
  perform pg_advisory_xact_lock(hashtextextended(p_key_hash, 0));

  -- Effacement automatique : rien n'est gardé plus de 24 h
  delete from public.identify_usage where created_at < now() - interval '24 hours';

  select count(*) filter (where created_at > now() - interval '1 hour'),
         count(*),
         min(created_at) filter (where created_at > now() - interval '1 hour'),
         min(created_at)
    into v_hour, v_day, v_oldest_hour, v_oldest_day
    from public.identify_usage
   where key_hash = p_key_hash;

  -- Attente : jusqu'à ce que la plus ancienne analyse sorte de la fenêtre
  if v_day >= p_day_limit then
    return jsonb_build_object('allowed', false, 'retry_after_s',
      greatest(1, ceil(extract(epoch from v_oldest_day + interval '24 hours' - now()))::integer));
  end if;
  if v_hour >= p_hour_limit then
    return jsonb_build_object('allowed', false, 'retry_after_s',
      greatest(1, ceil(extract(epoch from v_oldest_hour + interval '1 hour' - now()))::integer));
  end if;

  insert into public.identify_usage (key_hash) values (p_key_hash);
  return jsonb_build_object('allowed', true);
end;
$$;

-- ── 4. Classement : version de 011 ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_leaderboard(max_rows integer DEFAULT 50)
RETURNS TABLE (username text, avatar smallint, seen_count integer, score integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.username,
    p.avatar,
    count(*)::integer AS seen_count,
    sum(CASE
          -- earnsPoints() de lib/points.js
          WHEN c.proposed_aircraft_ids IS NOT NULL
           AND NOT (c.aircraft_id = ANY (c.proposed_aircraft_ids)) THEN 0
          WHEN a.rarity = 1 THEN 10
          WHEN a.rarity = 2 THEN 25
          WHEN a.rarity = 3 THEN 50
          WHEN a.rarity = 4 THEN 100
          WHEN a.rarity = 5 THEN 200
          ELSE 0
        END)::integer AS score
  FROM public.captures c
  JOIN public.profiles p ON p.id = c.user_id
  JOIN public.aircraft a ON a.id = c.aircraft_id AND a.visible
  WHERE c.status = 'seen'
  GROUP BY p.id, p.username, p.avatar
  ORDER BY score DESC, seen_count DESC, lower(p.username)
  LIMIT least(greatest(coalesce(max_rows, 50), 1), 100);
$$;

-- ── 5. Admin : versions de 013 ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admins a WHERE a.user_id = (SELECT auth.uid()));
$$;
CREATE OR REPLACE FUNCTION public.get_admin_stats()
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

-- ── 6. Vues du chatbot : version de 014 ─────────────────────────────────────
-- ── Une ligne par photo gardée ───────────────────────────────────────────────
CREATE VIEW chatbot.user_photos AS
SELECT
  c.user_id,
  p.username,
  c.id                       AS capture_id,
  ph.id                      AS photo_id,
  ph.position                AS photo_position,
  (ph.photo_path = c.photo_path) AS is_cover,
  ph.photo_path,                                   -- bucket privé « captures »
  ph.created_at              AS photo_added_at,
  c.seen_at,
  c.place,
  a.id                       AS aircraft_id,
  a.name                     AS aircraft_name,
  a.manufacturer,
  a.category,
  a.rarity,
  round(c.confidence * 100)  AS gemini_confidence_pct,
  c.identification_level,
  c.proposed_name            AS gemini_proposed_name
FROM public.capture_photos ph
JOIN public.captures c ON c.id = ph.capture_id
JOIN public.profiles p ON p.id = c.user_id
JOIN public.aircraft a ON a.id = c.aircraft_id;

-- ── Une ligne par avion du Hangar ────────────────────────────────────────────
CREATE VIEW chatbot.user_hangar AS
SELECT
  c.user_id,
  p.username,
  c.id                 AS capture_id,
  c.status,                                        -- 'seen' (vu en vrai) ou 'collection'
  c.seen_at,
  c.created_at         AS added_at,
  c.place,
  a.id                 AS aircraft_id,
  a.name               AS aircraft_name,
  a.manufacturer,
  a.category,
  a.rarity,
  (SELECT count(*) FROM public.capture_photos ph WHERE ph.capture_id = c.id) AS photo_count,
  CASE
    WHEN c.status <> 'seen' THEN 0
    WHEN c.proposed_aircraft_ids IS NOT NULL
     AND NOT (c.aircraft_id = ANY (c.proposed_aircraft_ids)) THEN 0
    WHEN a.rarity = 1 THEN 10
    WHEN a.rarity = 2 THEN 25
    WHEN a.rarity = 3 THEN 50
    WHEN a.rarity = 4 THEN 100
    WHEN a.rarity = 5 THEN 200
    ELSE 0
  END                  AS points
FROM public.captures c
JOIN public.profiles p ON p.id = c.user_id
JOIN public.aircraft a ON a.id = c.aircraft_id;

-- (chatbot.aircraft n'a pas été touchée par la 016 : elle reste telle quelle)

COMMENT ON VIEW chatbot.user_photos IS 'Chatbot : une ligne par photo gardée, à filtrer par user_id';
COMMENT ON VIEW chatbot.user_hangar IS 'Chatbot : une ligne par avion du Hangar, à filtrer par user_id';
GRANT SELECT ON chatbot.user_photos, chatbot.user_hangar TO n8n_reader;

COMMIT;

NOTIFY pgrst, 'reload schema';
