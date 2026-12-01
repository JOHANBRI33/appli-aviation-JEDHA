-- =============================================================================
-- Migration 006 : correspondance code de type OACI → avion du catalogue
-- À exécuter APRÈS 001 et 002 (indépendante de 005_events), dans l'éditeur SQL de Supabase.
-- Puis remplir la table avec supabase/seed/icao_types.sql (relu par le PO).
--
-- Pourquoi : la carte des avions en vol (/ciel) reçoit d'adsb.lol le code de
-- type OACI de chaque avion (« A320 », « B738 »…). Wikidata n'a pas de
-- propriété pour ce code : la correspondance est donc écrite à la main.
--
-- Une ligne par code. Un code mène à un seul avion (clé primaire) ; un avion
-- peut avoir plusieurs codes (B736, B737, B738, B739 → b737).
-- =============================================================================

BEGIN;

CREATE TABLE public.aircraft_icao_types (
  -- Code de type OACI (Doc 8643) : 2 à 4 lettres majuscules ou chiffres
  icao_type   text        PRIMARY KEY
              CONSTRAINT aircraft_icao_types_format CHECK (icao_type ~ '^[A-Z0-9]{2,4}$'),

  -- Avion du catalogue. Sans cascade, comme captures : on masque un avion
  -- (visible = false), on ne le supprime pas.
  aircraft_id text        NOT NULL REFERENCES public.aircraft (id),

  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Retrouver les codes d'un avion
CREATE INDEX aircraft_icao_types_aircraft_id_idx ON public.aircraft_icao_types (aircraft_id);

-- =============================================================================
-- RLS : lecture publique, comme la table aircraft ; aucune écriture pour
-- anon et authenticated (pas de politique INSERT / UPDATE / DELETE).
-- La table se remplit depuis l'éditeur SQL de Supabase.
-- =============================================================================
ALTER TABLE public.aircraft_icao_types ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.aircraft_icao_types FROM anon, authenticated;
GRANT SELECT ON public.aircraft_icao_types TO anon, authenticated;

CREATE POLICY "lecture publique des codes OACI"
  ON public.aircraft_icao_types
  FOR SELECT
  TO anon, authenticated
  USING (true);

COMMIT;
