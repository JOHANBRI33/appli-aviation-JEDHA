-- =============================================================================
-- supabase/migrations/015_museums.sql
--
-- Musées d'aviation de France (décision d'équipe du 10/12/2026), affichés
-- dans l'onglet « Musées » du Calendrier et sur la carte du Ciel.
--
-- Une ligne par musée, venue de Wikidata (npm run import:musees), relue par
-- l'équipe avant d'être affichée : comme les meetings, un musée n'apparaît
-- que s'il est relu (verified) et visible.
--
-- À exécuter dans Supabase (SQL Editor), puis supabase/seed/museums.sql.
-- =============================================================================

CREATE TABLE public.museums (
  -- Numéro Wikidata du musée (« Q3329800 ») ; « manuel-… » pour un musée ajouté à la main
  id               text PRIMARY KEY,
  name             text NOT NULL,
  -- Commune et numéro du département : « Mérignac », « 33 »
  city             text,
  department       text,
  -- Position du musée (jamais celle des utilisateurs)
  lat              double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon              double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  -- Site officiel et article Wikipédia en français (liens affichés)
  url              text,
  wikipedia_url    text,
  -- Photo Wikimedia Commons : auteur et licence toujours affichés sous la photo
  image_url        text,
  image_author     text,
  image_license    text,
  image_license_url text,
  image_source_url text,
  -- 'wikidata' (import) ou 'manuel' (ajouté par l'équipe dans le Table Editor)
  source           text NOT NULL DEFAULT 'wikidata' CHECK (source IN ('wikidata', 'manuel')),
  -- false = pas encore relu : jamais affiché
  verified         boolean NOT NULL DEFAULT false,
  -- false = masqué sans supprimer (musée fermé, pas vraiment un musée d'aviation)
  visible          boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- updated_at mis à jour automatiquement (fonction créée par la migration 001)
CREATE TRIGGER trg_museums_updated_at
  BEFORE UPDATE ON public.museums
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY
-- Lecture publique des musées relus et visibles. Aucune écriture pour anon /
-- authenticated : l'équipe écrit par le SQL Editor (seed) ou le Table Editor.
-- =============================================================================
ALTER TABLE public.museums ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lecture publique des musées relus"
  ON public.museums FOR SELECT
  TO anon, authenticated
  USING (verified AND visible);

GRANT SELECT ON public.museums TO anon, authenticated;
