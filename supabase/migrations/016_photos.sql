-- 016_photos.sql — refonte : une seule table « photos » pour le Hangar
--
-- Branche feat/refonte-schema. Testée le 10/12/2026 sur le projet de test
-- flight-hunter-test (calculs, RLS, triche, reprise de données à l'ancienne,
-- retour arrière). NE PAS exécuter sur la vraie base avant que le code de
-- l'appli soit passé sur photos (sinon le Hangar et l'ajout de photos cassent).
-- Plan de secours : supabase/retour-arriere/016_retour_arriere.sql
--
-- Avant : un avion vu = une ligne dans captures + ses photos dans capture_photos.
-- Après : une ligne par photo dans « photos » ; le Hangar, les points et le
-- classement se calculent à partir d'elle.
--
-- (L'anti-triche noté « migration 015 » dans CLAUDE.md devient la 017 : la 015 est prise par les musées.)
--
-- AVANT D'EXÉCUTER SUR LA VRAIE BASE : faire une sauvegarde, puis lancer
-- cette requête et noter les chiffres (« collection_perdus » = avions ajoutés
-- sans photo, qui ne seront PAS repris) :
--
--   SELECT
--     (SELECT count(*) FROM public.captures WHERE status = 'seen')       AS avions_vus,
--     (SELECT count(*) FROM public.capture_photos)                       AS photos,
--     (SELECT count(*) FROM public.captures WHERE status = 'collection') AS collection_perdus,
--     (SELECT count(*) FROM public.admins)                               AS admins;

BEGIN;

-- ── Bloc 1 : la table photos ─────────────────────────────────────────────────
CREATE TABLE public.photos (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Qui a pris la photo : rempli par la base, jamais envoyé par l'appli
  user_id       uuid        NOT NULL DEFAULT auth.uid()
                            REFERENCES public.profiles (id) ON DELETE CASCADE,

  -- Quel avion (on masque un avion du catalogue, on ne le supprime pas)
  aircraft_id   text        NOT NULL REFERENCES public.aircraft (id),

  -- Le fichier dans le bucket privé « captures » : <user_id>/<fichier>.jpg
  storage_path  text        NOT NULL,

  -- Photo de couverture de cet avion dans le Hangar (une seule, voir l'index)
  is_cover      boolean     NOT NULL DEFAULT false,

  -- Lieu en texte libre, facultatif ; jamais de GPS
  place         text        CHECK (place IS NULL OR char_length(place) <= 120),

  -- Ce que Gemini avait répondu (mêmes règles que captures, migration 011)
  confidence            numeric(3, 2) CHECK (confidence BETWEEN 0 AND 1),
  identification_level  text CHECK (identification_level IN ('categorie', 'famille', 'modele', 'appareil')),
  proposed_name         text CHECK (char_length(proposed_name) BETWEEN 1 AND 120),
  proposed_aircraft_id  text REFERENCES public.aircraft (id),
  proposed_aircraft_ids text[] CHECK (cardinality(proposed_aircraft_ids) <= 3
                                      AND array_position(proposed_aircraft_ids, NULL) IS NULL),

  created_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT photos_storage_path_unique UNIQUE (storage_path),
  CONSTRAINT photos_own_folder CHECK (split_part(storage_path, '/', 1) = user_id::text)
);

COMMENT ON TABLE public.photos IS
  'Une ligne par photo gardée d''un avion vu en vrai ; le Hangar se calcule à partir d''elle';

-- Une seule couverture par utilisateur et par avion
CREATE UNIQUE INDEX photos_one_cover_idx
  ON public.photos (user_id, aircraft_id) WHERE is_cover;

-- Accélère « les photos de tel avion de tel utilisateur » et la RLS
CREATE INDEX photos_user_aircraft_idx ON public.photos (user_id, aircraft_id);

-- ── Bloc 2 : 5 photos au plus par avion, droits et règles d'accès ───────────

-- Refuse une 6e photo du même avion pour le même utilisateur
CREATE FUNCTION public.photos_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT count(*) FROM public.photos p
      WHERE p.user_id = NEW.user_id AND p.aircraft_id = NEW.aircraft_id) >= 5 THEN
    RAISE EXCEPTION 'Cet avion a déjà 5 photos dans ton Hangar';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_photos_limit
  BEFORE INSERT ON public.photos
  FOR EACH ROW EXECUTE FUNCTION public.photos_limit();

-- Droits par colonne : l'appli envoie l'avion, le fichier et la réponse de
-- Gemini ; ensuite, seuls la couverture et le lieu peuvent changer.
-- Ni user_id, ni id, ni created_at : remplis par la base.
REVOKE ALL ON public.photos FROM anon, authenticated;
GRANT SELECT, DELETE ON public.photos TO authenticated;
GRANT INSERT (aircraft_id, storage_path, is_cover, place,
              confidence, identification_level, proposed_name,
              proposed_aircraft_id, proposed_aircraft_ids)
  ON public.photos TO authenticated;
GRANT UPDATE (is_cover, place) ON public.photos TO authenticated;

-- Row Level Security : chacun ne voit et ne touche que SES photos
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "photos lisibles par leur propriétaire"
  ON public.photos FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "photos ajoutées dans son propre dossier"
  ON public.photos FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid())
              AND split_part(storage_path, '/', 1) = (select auth.uid())::text);

CREATE POLICY "photos modifiables par leur propriétaire"
  ON public.photos FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "photos supprimables par leur propriétaire"
  ON public.photos FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

-- ── Bloc 3 : la vue hangar (une ligne par avion vu) ──────────────────────────
-- Rien n'est stocké : tout se calcule à partir de photos.
-- security_invoker : la vue lit avec les droits de la personne connectée,
-- donc la RLS de photos s'applique (chacun ne voit que SON Hangar).
--
-- Points : même règle que lib/points.js et la vue chatbot.user_hangar (bloc 7b),
-- à changer aux trois endroits ensemble ; get_leaderboard additionne cette vue. L'avion
-- rapporte ses points s'il faisait partie des candidats de Gemini ; une
-- liste absente (photos d'avant la 011) rapporte aussi ses points.
CREATE VIEW public.hangar
WITH (security_invoker = true)
AS
SELECT
  p.user_id,
  p.aircraft_id,
  a.rarity,
  min(p.created_at)  AS first_seen_at,         -- date de la carte à collectionner
  count(*)           AS photo_count,

  -- Couverture : la photo cochée, sinon la plus ancienne
  coalesce(
    (array_agg(p.storage_path) FILTER (WHERE p.is_cover))[1],
    (array_agg(p.storage_path ORDER BY p.created_at))[1]
  )                  AS cover_path,

  -- Lieu : le premier renseigné
  (array_agg(p.place ORDER BY p.created_at) FILTER (WHERE p.place IS NOT NULL))[1]
                     AS place,

  -- Rapporte-t-il ses points ? (earnsPoints de lib/points.js)
  bool_or(p.proposed_aircraft_ids IS NULL
          OR p.aircraft_id = ANY (p.proposed_aircraft_ids))
                     AS earns_points,

  CASE
    WHEN NOT bool_or(p.proposed_aircraft_ids IS NULL
                     OR p.aircraft_id = ANY (p.proposed_aircraft_ids)) THEN 0
    WHEN a.rarity = 1 THEN 10
    WHEN a.rarity = 2 THEN 25
    WHEN a.rarity = 3 THEN 50
    WHEN a.rarity = 4 THEN 100
    WHEN a.rarity = 5 THEN 200
    ELSE 0
  END                AS points
FROM public.photos p
JOIN public.aircraft a ON a.id = p.aircraft_id
GROUP BY p.user_id, p.aircraft_id, a.rarity;

COMMENT ON VIEW public.hangar IS
  'Hangar calculé : une ligne par avion vu en vrai (couverture, nombre de photos, points)';

REVOKE ALL ON public.hangar FROM anon, authenticated;
GRANT SELECT ON public.hangar TO authenticated;

-- ── Bloc 4 : le classement, recalculé à partir de la vue hangar ─────────────
-- Même nom, mêmes paramètres et mêmes colonnes qu'en 011 : la page
-- /classement n'a rien à changer.
-- SECURITY DEFINER : la fonction lit le Hangar de TOUS les joueurs, mais ne
-- renvoie que le pseudo, l'avatar, le nombre d'avions et le score.
-- Avions masqués du catalogue exclus, comme avant (a.visible).
CREATE OR REPLACE FUNCTION public.get_leaderboard(max_rows integer DEFAULT 50)
RETURNS TABLE (username text, avatar smallint, seen_count integer, score integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    pr.username,
    pr.avatar,
    count(*)::integer      AS seen_count,
    sum(h.points)::integer AS score
  FROM public.hangar h
  JOIN public.profiles pr ON pr.id = h.user_id
  JOIN public.aircraft a  ON a.id = h.aircraft_id AND a.visible
  GROUP BY pr.id, pr.username, pr.avatar
  ORDER BY score DESC, seen_count DESC, lower(pr.username)
  LIMIT least(greatest(coalesce(max_rows, 50), 1), 100);
$$;

REVOKE EXECUTE ON FUNCTION public.get_leaderboard(integer) FROM public, anon;
GRANT  EXECUTE ON FUNCTION public.get_leaderboard(integer) TO authenticated;

-- ── Bloc 5 : journal app_events et administrateurs ──────────────────────────

-- Journal ANONYME des actions (remplace identify_usage) : sert au quota
-- d'analyses, à la mesure d'audience et au funnel de l'écran admin.
-- Jamais d'adresse IP, d'email ni d'identifiant de compte en clair.
--   - key_hash : empreinte HMAC-SHA256 salée (lib/quota.js), seulement pour
--     le quota ; EFFACÉE après 24 h (la ligne reste, devenue anonyme) ;
--   - chaque ligne est supprimée après 13 mois.
CREATE TABLE public.app_events (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text        NOT NULL CHECK (kind IN ('identify', 'visit', 'signup', 'add_to_hangar')),
  key_hash    text        CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.app_events IS
  'Journal anonyme : quota (empreinte effacée après 24 h), audience et funnel ; lignes supprimées après 13 mois';

CREATE INDEX app_events_key_created_idx ON public.app_events (key_hash, created_at)
  WHERE key_hash IS NOT NULL;
CREATE INDEX app_events_kind_created_idx ON public.app_events (kind, created_at);

-- Personne ne lit ni n'écrit directement : seulement les fonctions ci-dessous
ALTER TABLE public.app_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_events FROM anon, authenticated;

-- Quota : même nom, mêmes paramètres et même réponse qu'en 008, lib/quota.js
-- n'a rien à changer. Les analyses sont maintenant des lignes 'identify'.
CREATE OR REPLACE FUNCTION public.consume_identify_quota(
  p_key_hash   text,
  p_hour_limit integer,
  p_day_limit  integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hour        integer;
  v_day         integer;
  v_oldest_hour timestamptz;
  v_oldest_day  timestamptz;
BEGIN
  IF p_key_hash IS NULL OR p_key_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'empreinte invalide';
  END IF;

  -- Une seule analyse comptée à la fois pour une même empreinte
  PERFORM pg_advisory_xact_lock(hashtextextended(p_key_hash, 0));

  -- Nettoyage : empreintes effacées après 24 h, lignes après 13 mois
  UPDATE public.app_events SET key_hash = NULL
   WHERE key_hash IS NOT NULL AND created_at < now() - interval '24 hours';
  DELETE FROM public.app_events WHERE created_at < now() - interval '13 months';

  SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour'),
         count(*),
         min(created_at) FILTER (WHERE created_at > now() - interval '1 hour'),
         min(created_at)
    INTO v_hour, v_day, v_oldest_hour, v_oldest_day
    FROM public.app_events
   WHERE kind = 'identify' AND key_hash = p_key_hash;

  IF v_day >= p_day_limit THEN
    RETURN jsonb_build_object('allowed', false, 'retry_after_s',
      greatest(1, ceil(extract(epoch FROM v_oldest_day + interval '24 hours' - now()))::integer));
  END IF;
  IF v_hour >= p_hour_limit THEN
    RETURN jsonb_build_object('allowed', false, 'retry_after_s',
      greatest(1, ceil(extract(epoch FROM v_oldest_hour + interval '1 hour' - now()))::integer));
  END IF;

  INSERT INTO public.app_events (kind, key_hash) VALUES ('identify', p_key_hash);
  RETURN jsonb_build_object('allowed', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_identify_quota(text, integer, integer) FROM public, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.consume_identify_quota(text, integer, integer) TO service_role;

-- Administrateurs : une case sur le profil au lieu de la table admins.
-- Aucun droit de lecture ni d'écriture pour les comptes : on la coche dans
-- l'éditeur SQL (requête en fin de fichier).
ALTER TABLE public.profiles
  ADD COLUMN is_admin boolean NOT NULL DEFAULT false;

-- Même nom et même réponse qu'en 013 : l'appli n'a rien à changer
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(
    (SELECT p.is_admin FROM public.profiles p WHERE p.id = (SELECT auth.uid())),
    false);
$$;

-- ── Bloc 6 : reprise des données existantes ──────────────────────────────────
-- Les avions « vus en vrai » et leurs photos passent dans photos.
-- Les avions « collection » (sans photo) ne sont PAS repris (décision du
-- 10/12/2026) : les compter AVANT d'exécuter, avec la requête de l'en-tête.

-- 6a. Chaque photo de galerie devient une ligne de photos, avec les infos de
-- sa capture. La 1re photo (par position) garde la date seen_at : c'est la
-- date de la carte à collectionner.
INSERT INTO public.photos (
  user_id, aircraft_id, storage_path, is_cover, place,
  confidence, identification_level, proposed_name,
  proposed_aircraft_id, proposed_aircraft_ids, created_at)
SELECT
  c.user_id, c.aircraft_id, cp.photo_path,
  (cp.photo_path = c.photo_path),
  c.place,
  c.confidence, c.identification_level, c.proposed_name,
  c.proposed_aircraft_id, c.proposed_aircraft_ids,
  CASE WHEN row_number() OVER (PARTITION BY c.id ORDER BY cp.position) = 1
       THEN c.seen_at ELSE cp.created_at END
FROM public.capture_photos cp
JOIN public.captures c ON c.id = cp.capture_id
WHERE c.status = 'seen';

-- 6b. Filet de sécurité : une couverture qui ne serait pas dans la galerie
INSERT INTO public.photos (
  user_id, aircraft_id, storage_path, is_cover, place,
  confidence, identification_level, proposed_name,
  proposed_aircraft_id, proposed_aircraft_ids, created_at)
SELECT
  c.user_id, c.aircraft_id, c.photo_path, true, c.place,
  c.confidence, c.identification_level, c.proposed_name,
  c.proposed_aircraft_id, c.proposed_aircraft_ids, c.seen_at
FROM public.captures c
WHERE c.status = 'seen'
  AND NOT EXISTS (SELECT 1 FROM public.photos p WHERE p.storage_path = c.photo_path);

-- 6c. Vérification : autant d'avions dans le Hangar qu'avant, sinon TOUT
-- est annulé (rien ne change dans la base).
DO $$
DECLARE
  avant integer;
  apres integer;
BEGIN
  SELECT count(*) INTO avant FROM public.captures WHERE status = 'seen';
  SELECT count(*) INTO apres FROM (SELECT DISTINCT user_id, aircraft_id FROM public.photos) t;
  IF avant <> apres THEN
    RAISE EXCEPTION 'Reprise incomplète : % avions vus avant, % après. Migration annulée.', avant, apres;
  END IF;
  RAISE NOTICE 'Reprise vérifiée : % avions vus, % photos.', apres, (SELECT count(*) FROM public.photos);
END;
$$;

-- 6d. Administrateurs : la table admins devient la case is_admin
UPDATE public.profiles SET is_admin = true
WHERE id IN (SELECT user_id FROM public.admins);

-- 6e. Les anciennes tables sont RENOMMÉES, pas supprimées : filet de
-- sécurité jusqu'à ce que l'équipe décide de les effacer. Plus aucun droit
-- pour les comptes : l'appli ne peut plus y lire ni y écrire.
ALTER TABLE public.captures       RENAME TO captures_old;
ALTER TABLE public.capture_photos RENAME TO capture_photos_old;
ALTER TABLE public.admins         RENAME TO admins_old;
ALTER TABLE public.identify_usage RENAME TO identify_usage_old;

REVOKE ALL ON public.captures_old, public.capture_photos_old,
              public.admins_old, public.identify_usage_old
  FROM anon, authenticated;

-- ── Bloc 7 : écran admin et chatbot, refaits sur photos ──────────────────────

-- 7a. Chiffres de l'écran admin : même nom et même JSON qu'en 013 (la page
-- /admin n'a rien à changer). collection_total vaut toujours 0 : la
-- collection n'existe plus. « Avion vu » = 1re photo d'un avion.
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
  seen AS (                             -- un avion vu = sa 1re photo
    SELECT DISTINCT ON (ph.user_id, ph.aircraft_id)
           ph.user_id, ph.aircraft_id, ph.created_at AS seen_at,
           ph.confidence, ph.identification_level,
           ph.proposed_aircraft_id, ph.proposed_aircraft_ids
    FROM public.photos ph
    ORDER BY ph.user_id, ph.aircraft_id, ph.created_at
  ),
  per_user AS (
    SELECT p.id, count(s.aircraft_id) AS seen_count
    FROM public.profiles p
    LEFT JOIN seen s ON s.user_id = p.id
    GROUP BY p.id
  ),
  identified AS (
    SELECT * FROM seen WHERE proposed_aircraft_ids IS NOT NULL
  ),
  days AS (
    SELECT generate_series(current_date - 13, current_date, interval '1 day')::date AS day
  )
  SELECT jsonb_build_object(
    'generated_at', now(),

    'accounts', jsonb_build_object(
      'total',     (SELECT count(*) FROM public.profiles),
      'new_7d',    (SELECT count(*) FROM public.profiles WHERE created_at >= now() - interval '7 days'),
      'new_30d',   (SELECT count(*) FROM public.profiles WHERE created_at >= now() - interval '30 days'),
      'active_7d', (SELECT count(DISTINCT user_id) FROM public.photos WHERE created_at >= now() - interval '7 days')
    ),

    'captures', jsonb_build_object(
      'seen_total',        (SELECT count(*) FROM seen),
      'seen_7d',           (SELECT count(*) FROM seen WHERE seen_at >= now() - interval '7 days'),
      'collection_total',  0,
      'distinct_aircraft', (SELECT count(DISTINCT aircraft_id) FROM seen),
      'photos_total',      (SELECT count(*) FROM public.photos)
    ),

    'identification', jsonb_build_object(
      'analyses_24h',       (SELECT count(*) FROM public.app_events
                             WHERE kind = 'identify' AND created_at >= now() - interval '24 hours'),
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

-- 7b. Vues du chatbot (014) : elles lisaient les anciennes tables, on les
-- refait sur photos et hangar. Même schéma, même rôle n8n_reader.
-- La colonne status disparaît (plus de collection).
DROP VIEW chatbot.user_photos;
DROP VIEW chatbot.user_hangar;

CREATE VIEW chatbot.user_photos AS
SELECT
  ph.user_id,
  pr.username,
  ph.id                      AS photo_id,
  ph.is_cover,
  ph.storage_path            AS photo_path,        -- bucket privé « captures »
  ph.created_at              AS photo_added_at,
  ph.place,
  a.id                       AS aircraft_id,
  a.name                     AS aircraft_name,
  a.manufacturer,
  a.category,
  a.rarity,
  round(ph.confidence * 100) AS gemini_confidence_pct,
  ph.identification_level,
  ph.proposed_name           AS gemini_proposed_name
FROM public.photos ph
JOIN public.profiles pr ON pr.id = ph.user_id
JOIN public.aircraft a  ON a.id = ph.aircraft_id;

-- user_hangar calcule le Hangar directement à partir de photos, SANS passer
-- par la vue public.hangar : celle-ci est en security_invoker (droits de la
-- personne qui demande), elle vérifierait donc les droits de n8n_reader sur
-- photos et refuserait (« permission denied for table photos », vu au test
-- du 10/12/2026). Les vues du schéma chatbot lisent avec les droits de leur
-- propriétaire, comme user_photos.
-- Points : MÊME RÈGLE que la vue public.hangar et lib/points.js (à changer
-- aux trois endroits ensemble).
CREATE VIEW chatbot.user_hangar AS
SELECT
  p.user_id,
  pr.username,
  min(p.created_at) AS first_seen_at,
  (array_agg(p.place ORDER BY p.created_at) FILTER (WHERE p.place IS NOT NULL))[1]
                    AS place,
  a.id              AS aircraft_id,
  a.name            AS aircraft_name,
  a.manufacturer,
  a.category,
  a.rarity,
  count(*)          AS photo_count,
  CASE
    WHEN NOT bool_or(p.proposed_aircraft_ids IS NULL
                     OR p.aircraft_id = ANY (p.proposed_aircraft_ids)) THEN 0
    WHEN a.rarity = 1 THEN 10
    WHEN a.rarity = 2 THEN 25
    WHEN a.rarity = 3 THEN 50
    WHEN a.rarity = 4 THEN 100
    WHEN a.rarity = 5 THEN 200
    ELSE 0
  END               AS points
FROM public.photos p
JOIN public.profiles pr ON pr.id = p.user_id
JOIN public.aircraft a  ON a.id = p.aircraft_id
GROUP BY p.user_id, pr.username, a.id, a.name, a.manufacturer, a.category, a.rarity;

COMMENT ON VIEW chatbot.user_photos IS 'Chatbot : une ligne par photo gardée, à filtrer par user_id';
COMMENT ON VIEW chatbot.user_hangar IS 'Chatbot : une ligne par avion du Hangar, à filtrer par user_id';

GRANT SELECT ON chatbot.user_photos, chatbot.user_hangar TO n8n_reader;

COMMIT;

-- PostgREST relit le schéma : les nouvelles tables sont utilisables tout de suite
NOTIFY pgrst, 'reload schema';

-- ── Cocher les administrateurs (à lancer APRÈS la migration, si besoin) ──────
--
-- UPDATE public.profiles SET is_admin = true
-- WHERE lower(username) IN ('jojo33', 'alex', 'fred', 'tatiana');
--
-- SELECT username FROM public.profiles WHERE is_admin;
