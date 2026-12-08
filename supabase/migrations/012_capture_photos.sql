-- 012_capture_photos.sql — plusieurs photos par avion vu en vrai
--
-- Branche feat/identification-photos. L'utilisateur envoie plusieurs photos
-- du même avion et choisit lui-même celles qu'il garde (1 à 5) et sa photo
-- de couverture.
--
--   capture_photos   toutes les photos gardées d'une capture « seen »,
--                    couverture comprise (5 au plus, positions 1 à 5)
--   captures.photo_path  reste la photo de COUVERTURE : le Hangar, l'accueil
--                    et les vignettes ne changent pas
--
-- Règles :
--   - chacun ne lit, n'ajoute et ne supprime que ses propres photos (RLS) ;
--   - on n'ajoute une photo qu'à SA capture « seen » ;
--   - la couverture peut changer, mais seulement vers une photo de la galerie
--     (captures_guard, qui refusait tout changement de photo_path) ;
--   - la couverture ne se supprime pas directement : il faut d'abord en
--     choisir une autre ; la dernière photo part avec « Retirer de mon
--     Hangar » (suppression de la capture, en cascade).
-- Bucket « captures » inchangé : privé, chacun dans son dossier <user_id>/.
--
-- AVANT D'EXÉCUTER : lancer la requête de vérification ci-dessous. Elle doit
-- renvoyer 0, sinon la copie des photos existantes (contrainte own_folder)
-- échouera et toute la migration sera annulée.
--
--   SELECT count(*) AS captures_hors_dossier
--   FROM public.captures
--   WHERE status = 'seen'
--     AND split_part(photo_path, '/', 1) <> user_id::text;
--
-- À exécuter dans l'éditeur SQL de Supabase, après 011.
-- Tout est dans une transaction : si une instruction échoue, rien ne change.

BEGIN;

-- ── Table ────────────────────────────────────────────────────────────────────
CREATE TABLE public.capture_photos (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Capture « seen » à laquelle la photo appartient ; supprimée avec elle
  capture_id  uuid        NOT NULL REFERENCES public.captures (id) ON DELETE CASCADE,

  -- Propriétaire, rempli par la base (comme captures.user_id) : sert à la RLS
  user_id     uuid        NOT NULL DEFAULT auth.uid()
                          REFERENCES public.profiles (id) ON DELETE CASCADE,

  -- Chemin dans le bucket privé « captures » : <user_id>/<fichier>.jpg
  photo_path  text        NOT NULL,

  -- Ordre d'affichage ; 1 à 5 et unique par capture : 5 photos au plus
  position    smallint    NOT NULL CHECK (position BETWEEN 1 AND 5),

  created_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT capture_photos_path_unique     UNIQUE (photo_path),
  CONSTRAINT capture_photos_position_unique UNIQUE (capture_id, position),
  CONSTRAINT capture_photos_own_folder      CHECK (split_part(photo_path, '/', 1) = user_id::text)
);

COMMENT ON TABLE public.capture_photos IS
  'Photos gardées d''un avion vu en vrai (5 au plus), couverture comprise ; la couverture est captures.photo_path';

-- La contrainte (capture_id, position) sert d'index pour « la galerie de la
-- capture X » ; celui-ci accélère la RLS (user_id).
CREATE INDEX capture_photos_user_id_idx ON public.capture_photos (user_id);

-- ── Photos déjà en base : chacune devient la 1re photo de sa galerie ────────
INSERT INTO public.capture_photos (capture_id, user_id, photo_path, position)
SELECT id, user_id, photo_path, 1
FROM public.captures
WHERE status = 'seen';

-- ── Droits par colonne ───────────────────────────────────────────────────────
-- Ni user_id (rempli par défaut), ni id, ni created_at. Pas d'UPDATE : une
-- photo ne change pas, on la supprime ou on en ajoute une autre.
REVOKE ALL ON public.capture_photos FROM anon, authenticated;
GRANT SELECT, DELETE ON public.capture_photos TO authenticated;
GRANT INSERT (capture_id, photo_path, position) ON public.capture_photos TO authenticated;

-- ── Row Level Security ───────────────────────────────────────────────────────
ALTER TABLE public.capture_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "photos de capture lisibles par leur propriétaire"
  ON public.capture_photos FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "photos de capture supprimables par leur propriétaire"
  ON public.capture_photos FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

-- Ajout seulement à SA capture « vu en vrai », dans SON dossier
CREATE POLICY "photos ajoutées à ses propres captures vues en vrai"
  ON public.capture_photos FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND split_part(photo_path, '/', 1) = (select auth.uid())::text
    AND EXISTS (
      SELECT 1 FROM public.captures c
      WHERE c.id = capture_id
        AND c.user_id = (select auth.uid())
        AND c.status = 'seen'
    )
  );

-- ── La couverture ne se supprime pas directement ────────────────────────────
-- Refus si la photo est la couverture de sa capture. Deux cas où la
-- suppression passe quand même, pour que « Retirer de mon Hangar » (DELETE
-- de la capture, puis cascade sur ses photos) fonctionne :
--   - pg_trigger_depth() > 1 : suppression lancée par la cascade (la clé
--     étrangère agit depuis un trigger interne), pas par l'utilisateur ;
--   - la capture parente n'existe plus (déjà supprimée par la commande en cours).
-- Si le test « retirer un avion de test » échoue malgré tout, voir le PLAN B
-- en fin de fichier.
CREATE FUNCTION public.capture_photos_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF pg_trigger_depth() = 1
     AND EXISTS (
       SELECT 1 FROM public.captures c
       WHERE c.id = OLD.capture_id AND c.photo_path = OLD.photo_path
     ) THEN
    RAISE EXCEPTION 'La photo de couverture ne peut pas être supprimée : choisis d''abord une autre couverture';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_capture_photos_guard
  BEFORE DELETE ON public.capture_photos
  FOR EACH ROW EXECUTE FUNCTION public.capture_photos_guard();

-- ── captures_guard : la couverture peut changer, vers une photo de la galerie
-- Corps identique à 011, sauf photo_path : sur une capture « seen », il peut
-- changer s'il désigne une photo de la galerie de CETTE capture.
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
    OR NEW.confidence            IS DISTINCT FROM OLD.confidence
    OR NEW.identification_level  IS DISTINCT FROM OLD.identification_level
    OR NEW.proposed_name         IS DISTINCT FROM OLD.proposed_name
    OR NEW.proposed_aircraft_id  IS DISTINCT FROM OLD.proposed_aircraft_id
    OR NEW.proposed_aircraft_ids IS DISTINCT FROM OLD.proposed_aircraft_ids THEN
      RAISE EXCEPTION 'Avion déjà vu en vrai : seuls le lieu et la photo de couverture peuvent être modifiés';
    END IF;
    IF NEW.photo_path IS DISTINCT FROM OLD.photo_path AND NOT EXISTS (
         SELECT 1 FROM public.capture_photos p
         WHERE p.capture_id = OLD.id AND p.photo_path = NEW.photo_path
       ) THEN
      RAISE EXCEPTION 'La photo de couverture doit être une photo de la galerie de cet avion';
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

COMMIT;

-- PostgREST relit le schéma : la nouvelle table est utilisable tout de suite
NOTIFY pgrst, 'reload schema';

-- ═════════════════════════════════════════════════════════════════════════════
-- PLAN B — seulement si « Retirer de mon Hangar » échoue avec le message
-- « La photo de couverture ne peut pas être supprimée » après la migration.
-- On retire la protection côté base ; l'appli la garde (bouton désactivé et
-- vérification dans la Server Action deleteCapturePhoto).
--
--   DROP TRIGGER trg_capture_photos_guard ON public.capture_photos;
--   DROP FUNCTION public.capture_photos_guard();
--   NOTIFY pgrst, 'reload schema';
-- ═════════════════════════════════════════════════════════════════════════════
