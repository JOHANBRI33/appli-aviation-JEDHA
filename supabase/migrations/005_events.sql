-- =============================================================================
-- Migration 005 : table events (meetings et salons de l'écran Calendrier)
-- À exécuter dans l'éditeur SQL de Supabase, après la migration 004.
--
-- Remplace la liste écrite à la main dans lib/evenements.js. Deux sources :
--   - 'manuel'     : saisi par l'équipe (les 7 événements de départ, plus bas) ;
--   - 'openagenda' : repéré automatiquement chaque semaine sur OpenAgenda par
--                    la route /api/evenements/import, avec verified = false.
-- Comme pour la table aircraft, l'écran n'affiche que les lignes relues par
-- l'équipe (verified = true) : un faux positif d'OpenAgenda n'apparaît jamais.
-- =============================================================================

CREATE TABLE public.events (

  -- Identifiant court : « salon-du-bourget », ou « openagenda-<uid> »
  id           text        PRIMARY KEY,

  name         text        NOT NULL,
  -- Lieu affiché (« Lyon – Bron (69) »)
  place        text        NOT NULL,

  -- Saison (année) et mois de l'événement : le mois sert au filtre de l'écran,
  -- et reste connu même quand les dates ne le sont pas encore.
  season       integer     NOT NULL,
  month        integer     NOT NULL CHECK (month BETWEEN 1 AND 12),

  -- Dates (fin facultative). NULL tant que l'organisateur ne les a pas annoncées.
  starts_on    date,
  ends_on      date,
  -- true si les dates viennent de l'organisateur
  confirmed    boolean     NOT NULL DEFAULT false,

  -- Précision affichée sous le lieu, et site officiel
  note         text,
  url          text,

  -- ── Provenance ─────────────────────────────────────────────────────────────
  source       text        NOT NULL DEFAULT 'manuel'
               CHECK (source IN ('manuel', 'openagenda')),
  -- Identifiant de l'événement chez la source (uid OpenAgenda) : évite les doublons
  source_id    text,

  -- false = repéré automatiquement, pas encore relu ; l'écran ne l'affiche pas.
  -- Pour valider : passer la case à true dans le Table Editor de Supabase.
  verified     boolean     NOT NULL DEFAULT false,
  -- false = masqué sans supprimer (faux positif écarté, événement annulé)
  visible      boolean     NOT NULL DEFAULT true,

  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),

  UNIQUE (source, source_id),
  CHECK (ends_on IS NULL OR starts_on IS NOT NULL AND ends_on >= starts_on)
);

CREATE INDEX events_season_idx ON public.events (season, month);

-- updated_at mis à jour automatiquement (fonction créée par la migration 001)
CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY
-- Lecture publique des événements relus et visibles. Aucune écriture pour
-- anon / authenticated : seule la route d'import (clé service_role) et
-- l'équipe (Table Editor) écrivent dans la table.
-- =============================================================================
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lecture publique des événements relus"
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (verified AND visible);

-- =============================================================================
-- Données de départ : la liste de lib/evenements.js, vérifiée le 16/11/2026
-- (calendrier MILAVIA et sites des organisateurs). Déjà relue : verified = true.
-- =============================================================================
INSERT INTO public.events
  (id, name, place, season, month, starts_on, ends_on, confirmed, note, url, verified)
VALUES
  ('temps-des-helices', 'Le Temps des Hélices', 'Cerny – La Ferté-Alais (91)', 2027, 5,
   NULL, NULL, false, 'Chaque année à la Pentecôte : dates 2027 pas encore annoncées', NULL, true),
  ('fete-air-espace-mureaux', 'Fête de l’Air et de l’Espace', 'Les Mureaux – Verneuil (78)', 2027, 5,
   NULL, NULL, false, 'Tous les deux ans, de retour en mai 2027', NULL, true),
  ('france-air-expo', 'France Air Expo', 'Lyon – Bron (69)', 2027, 5,
   '2027-05-27', '2027-05-29', true, 'Salon de l’aviation générale', 'https://www.franceairexpo.com/', true),
  ('salon-du-bourget', 'Salon du Bourget', 'Le Bourget (93)', 2027, 6,
   '2027-06-14', '2027-06-20', true, 'Ouvert au grand public du 18 au 20 juin', 'https://www.siae.fr/', true),
  ('defile-14-juillet', 'Défilé aérien du 14 Juillet', 'Paris, Champs-Élysées (75)', 2027, 7,
   '2027-07-14', NULL, true, 'Passage des avions au-dessus du défilé militaire', NULL, true),
  ('meeting-roanne', 'Meeting aérien de Roanne', 'Roanne – Renaison (42)', 2027, 9,
   '2027-09-11', '2027-09-12', true, NULL, 'http://www.meeting-roanne.net/', true),
  ('air-legend', 'Paris Villaroche Air Legend', 'Melun – Villaroche (77)', 2027, 9,
   '2027-09-11', '2027-09-12', true, NULL, 'https://airlegend.fr/', true);
