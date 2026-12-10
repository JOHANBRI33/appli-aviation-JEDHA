-- 014_chatbot_views.sql — vues de lecture pour le chatbot (n8n)
--
-- Décision d'équipe du 10/12/2026 : un chatbot (branché avec n8n) doit lire
-- facilement les photos et le Hangar d'un utilisateur. Plutôt que de
-- refaire les tables de l'appli (captures, capture_photos, aircraft), on
-- ajoute des VUES qui les rassemblent, toutes rattachées à user_id
-- (l'identifiant unique du compte, = auth.users.id) :
--
--   chatbot.user_photos : une ligne par photo gardée (avion, date, lieu,
--                         couverture, confiance et niveau de Gemini) ;
--   chatbot.user_hangar : une ligne par avion du Hangar (vu en vrai ou en
--                         collection, nombre de photos, points) ;
--   chatbot.aircraft    : le catalogue visible (fiche de chaque avion).
--
-- Sécurité :
--   - schéma « chatbot » séparé, NON exposé par l'API de Supabase
--     (seuls public et graphql_public le sont) : ni anon ni authenticated
--     n'y ont accès ;
--   - rôle « n8n_reader » en LECTURE SEULE sur ces 3 vues, rien d'autre
--     (ni les tables, ni auth.users, ni les emails, ni le Storage) ;
--   - le rôle est créé SANS mot de passe (NOLOGIN) : on l'active à la main
--     dans l'éditeur SQL (voir en bas), le mot de passe n'est jamais dans
--     le dépôt ;
--   - le chatbot doit TOUJOURS filtrer par user_id (celui de l'utilisateur
--     connecté, transmis par le serveur de l'appli) : ces vues montrent les
--     données de tous les comptes.
--
-- Points : même règle que get_leaderboard (migration 011) et lib/points.js.
--
-- À exécuter dans l'éditeur SQL de Supabase, après 012.
-- (L'anti-triche noté « migration 014 » dans CLAUDE.md devient la 015.)

BEGIN;

CREATE SCHEMA chatbot;
REVOKE ALL ON SCHEMA chatbot FROM public, anon, authenticated;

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

-- ── Le catalogue (fiches publiques) ──────────────────────────────────────────
CREATE VIEW chatbot.aircraft AS
SELECT
  id, name, manufacturer, category, description, rarity, units_built,
  first_flight, service_entry, retirement, country_of_origin, engines,
  max_speed_kmh, length_m, wingspan_m, height_m, range_km, ceiling_m,
  wikipedia_url, verified
FROM public.aircraft
WHERE visible;

COMMENT ON VIEW chatbot.user_photos IS 'Chatbot : une ligne par photo gardée, à filtrer par user_id';
COMMENT ON VIEW chatbot.user_hangar IS 'Chatbot : une ligne par avion du Hangar, à filtrer par user_id';
COMMENT ON VIEW chatbot.aircraft    IS 'Chatbot : catalogue visible (fiches publiques)';

-- ── Rôle en lecture seule pour n8n ───────────────────────────────────────────
CREATE ROLE n8n_reader NOLOGIN;
GRANT USAGE ON SCHEMA chatbot TO n8n_reader;
GRANT SELECT ON chatbot.user_photos, chatbot.user_hangar, chatbot.aircraft TO n8n_reader;
ALTER ROLE n8n_reader SET search_path = chatbot;
ALTER ROLE n8n_reader SET default_transaction_read_only = on;   -- même par erreur, aucune écriture
ALTER ROLE n8n_reader SET statement_timeout = '10s';

COMMIT;

-- ── Activer le rôle (à lancer à la main, APRÈS la migration) ─────────────────
-- Choisir un long mot de passe aléatoire, le garder hors du dépôt
-- (gestionnaire de mots de passe), et le saisir seulement dans n8n.
--
-- ALTER ROLE n8n_reader WITH LOGIN PASSWORD 'un-long-mot-de-passe-aleatoire';
--
-- Couper l'accès du chatbot à tout moment :
-- ALTER ROLE n8n_reader WITH NOLOGIN;
