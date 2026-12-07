-- 011_capture_identification.sql — ce que Gemini avait proposé, et les points
--
-- Branche feat/identification-niveaux. Gemini renvoie un niveau (categorie,
-- famille, modele, appareil) et 1 à 3 candidats ; l'utilisateur peut
-- corriger (« Ce n'est pas ça ») en choisissant un autre candidat ou un avion
-- du catalogue.
--
-- L'avion RETENU reste captures.aircraft_id (c'est lui qui entre au Hangar).
-- On garde en plus ce que Gemini avait PROPOSÉ :
--   identification_level  niveau atteint par Gemini
--   proposed_name         1er candidat, tel que Gemini l'a nommé
--   proposed_aircraft_id  1er candidat dans le catalogue (null s'il n'y est pas)
--   proposed_aircraft_ids tous les candidats rattachés au catalogue
-- et captures.confidence (existante, 0–1) devient la confiance du 1er
-- candidat, même après une correction.
-- « Corrigé par l'utilisateur » = proposed_aircraft_id IS DISTINCT FROM aircraft_id.
--
-- POINTS (décision d'équipe du 07/12/2026) : un avion vu en vrai rapporte
-- ses points seulement s'il fait partie de proposed_aircraft_ids. Choisi par
-- la recherche dans le catalogue : il entre au Hangar, 0 point. Les
-- captures d'avant cette migration (proposed_aircraft_ids null) gardent
-- leurs points. Règle À GARDER IDENTIQUE à earnsPoints() (lib/points.js).
--
-- LIMITE : ces colonnes sont écrites depuis le navigateur, avec la session de
-- l'utilisateur (RLS). Elles servent aux statistiques, pas à empêcher la
-- triche : un utilisateur qui écrit lui-même dans l'API peut les remplir à
-- sa guise. À reprendre après la soutenance (écriture côté serveur).
--
-- À exécuter dans l'éditeur SQL de Supabase, après 003 et 009.
-- Tout est dans une transaction : si une instruction échoue, rien ne change.

BEGIN;

-- ── Colonnes ─────────────────────────────────────────────────────────────────
ALTER TABLE public.captures
  ADD COLUMN identification_level text
    CONSTRAINT captures_identification_level_values
    CHECK (identification_level IN ('categorie', 'famille', 'modele', 'appareil')),
  ADD COLUMN proposed_name text
    CONSTRAINT captures_proposed_name_length
    CHECK (char_length(proposed_name) BETWEEN 1 AND 120),
  ADD COLUMN proposed_aircraft_id text
    REFERENCES public.aircraft (id),            -- pas de cascade, comme aircraft_id
  ADD COLUMN proposed_aircraft_ids text[]
    CONSTRAINT captures_proposed_aircraft_ids_shape
    CHECK (cardinality(proposed_aircraft_ids) <= 3
           AND array_position(proposed_aircraft_ids, NULL) IS NULL);

COMMENT ON COLUMN public.captures.identification_level IS
  'Niveau atteint par Gemini : categorie, famille, modele ou appareil';
COMMENT ON COLUMN public.captures.proposed_name IS
  '1er candidat de Gemini, tel qu''il l''a nommé (titre Wikipédia anglais)';
COMMENT ON COLUMN public.captures.proposed_aircraft_id IS
  '1er candidat de Gemini dans le catalogue, null s''il n''y est pas';
COMMENT ON COLUMN public.captures.proposed_aircraft_ids IS
  'Candidats de Gemini rattachés au catalogue ; aircraft_id hors de la liste = 0 point';

-- Accélère la vérification de la clé étrangère (comme captures_aircraft_id_idx)
CREATE INDEX captures_proposed_aircraft_id_idx ON public.captures (proposed_aircraft_id);

-- ── Collection : ces champs restent vides ───────────────────────────────────
ALTER TABLE public.captures DROP CONSTRAINT captures_status_fields;
ALTER TABLE public.captures ADD CONSTRAINT captures_status_fields CHECK (
     (status = 'seen'       AND photo_path IS NOT NULL AND seen_at IS NOT NULL)
  OR (status = 'collection' AND photo_path IS NULL AND seen_at IS NULL
                            AND place IS NULL AND confidence IS NULL
                            AND identification_level IS NULL AND proposed_name IS NULL
                            AND proposed_aircraft_id IS NULL AND proposed_aircraft_ids IS NULL)
);

-- ── « Vu en vrai » : ces champs ne changent plus ────────────────────────────
-- Corps identique à 003, plus les 4 nouvelles colonnes.
CREATE OR REPLACE FUNCTION public.captures_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.seen_at := CASE WHEN NEW.status = 'seen' THEN now() END;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF OLD.status = 'seen' THEN
    IF NEW.status                IS DISTINCT FROM OLD.status
    OR NEW.photo_path            IS DISTINCT FROM OLD.photo_path
    OR NEW.confidence            IS DISTINCT FROM OLD.confidence
    OR NEW.identification_level  IS DISTINCT FROM OLD.identification_level
    OR NEW.proposed_name         IS DISTINCT FROM OLD.proposed_name
    OR NEW.proposed_aircraft_id  IS DISTINCT FROM OLD.proposed_aircraft_id
    OR NEW.proposed_aircraft_ids IS DISTINCT FROM OLD.proposed_aircraft_ids THEN
      RAISE EXCEPTION 'Avion déjà vu en vrai : seul le lieu peut être modifié';
    END IF;
    NEW.seen_at := OLD.seen_at;
  ELSIF NEW.status = 'seen' THEN
    NEW.seen_at := now();          -- passage collection → seen
  ELSE
    NEW.seen_at := NULL;           -- reste en collection
  END IF;
  RETURN NEW;
END;
$$;

-- ── Droits par colonne (comme confidence, voir 003) ─────────────────────────
GRANT INSERT (identification_level, proposed_name, proposed_aircraft_id, proposed_aircraft_ids)
  ON public.captures TO authenticated;
GRANT UPDATE (identification_level, proposed_name, proposed_aircraft_id, proposed_aircraft_ids)
  ON public.captures TO authenticated;

-- ── Classement : 0 point pour un avion choisi hors des candidats ────────────
-- Même signature qu'en 009 : CREATE OR REPLACE suffit. Barème À GARDER
-- IDENTIQUE à lib/points.js : rareté 1 → 10, 2 → 25, 3 → 50, 4 → 100, 5 → 200.
-- seen_count compte toujours tous les avions vus en vrai.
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

-- Mêmes droits qu'avant : utilisateurs connectés seulement
REVOKE EXECUTE ON FUNCTION public.get_leaderboard(integer) FROM public, anon;
GRANT  EXECUTE ON FUNCTION public.get_leaderboard(integer) TO authenticated;

COMMIT;

-- PostgREST relit le schéma : les nouvelles colonnes sont utilisables tout de suite
NOTIFY pgrst, 'reload schema';
