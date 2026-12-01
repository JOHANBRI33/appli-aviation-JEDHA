-- =============================================================================
-- Migration 006 : code OACI relié au modèle exact ou à un avion de la même famille
-- À exécuter APRÈS 005, dans l'éditeur SQL de Supabase (avant icao_types.sql).
--
-- Certains codes n'ont pas de fiche à eux et pointent vers un avion de la
-- même famille (A319 → fiche Airbus A320). La carte /ciel affiche alors le
-- vrai type (« Airbus A319 ») et un lien « Voir la fiche Airbus A320
-- (même famille) ».
--
--   • match_kind : 'exact' (par défaut) ou 'family' ;
--   • type_name  : nom du vrai type, facultatif, utile pour 'family'.
--     Nécessaire car adsb.lol ne donne que le code (« A319 ») dans la
--     réponse utilisée par la carte, pas le nom complet.
-- =============================================================================

BEGIN;

ALTER TABLE public.aircraft_icao_types
  ADD COLUMN match_kind text NOT NULL DEFAULT 'exact'
    CONSTRAINT aircraft_icao_types_match_kind CHECK (match_kind IN ('exact', 'family')),
  ADD COLUMN type_name text
    CONSTRAINT aircraft_icao_types_type_name_length CHECK (char_length(type_name) <= 80);

COMMIT;
