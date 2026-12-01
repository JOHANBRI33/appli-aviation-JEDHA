-- =============================================================================
-- Données : codes de type OACI → avions du catalogue (table aircraft_icao_types)
-- À exécuter APRÈS les migrations 005 et 006 et le seed aircraft.sql.
--
-- ⚠️  À FAIRE RELIRE PAR LE PO AVANT EXÉCUTION.
-- Source des codes : ICAO Doc 8643 « Aircraft Type Designators »
-- (https://www.icao.int/publications/doc8643). Les lignes marquées
-- « à vérifier » sont les moins sûres : à confirmer ou à supprimer.
--
-- Choix faits (à valider) :
--   • une famille sans fiche propre pointe vers la fiche la plus proche :
--     A319 → a320 (pas de fiche A319, marqué « famille » plus bas),
--     A300-600 → airbus-a300 (variante, donc modèle exact) ;
--   • E290 / E295 (E-Jet E2) pourraient aussi être marqués « famille » ;
--   • les codes militaires et de collection sont rares autour de Mérignac
--     mais utiles en meeting (avions déclarés avec un transpondeur).
--
-- Le fichier peut être relancé après correction : un code déjà présent est
-- mis à jour (ON CONFLICT). Un code dont l'avion n'existe pas dans le
-- catalogue est ignoré (JOIN), et la requête de la fin le signale.
-- =============================================================================

BEGIN;

INSERT INTO public.aircraft_icao_types (icao_type, aircraft_id)
SELECT v.icao_type, v.aircraft_id
FROM (VALUES
  -- ── Airbus ─────────────────────────────────────────────────────────────────
  ('A318', 'airbus-a318'),
  ('A319', 'a320'),
  ('A320', 'a320'),
  ('A321', 'a321'),
  ('A19N', 'airbus-a320neo-family'),
  ('A20N', 'airbus-a320neo-family'),
  ('A21N', 'airbus-a320neo-family'),
  ('BCS1', 'airbus-a220'),
  ('BCS3', 'airbus-a220'),
  ('A30B', 'airbus-a300'),
  ('A306', 'airbus-a300'),
  ('A310', 'airbus-a310'),
  ('A3ST', 'airbus-beluga'),
  ('A332', 'airbus-a330'),
  ('A333', 'airbus-a330'),
  ('A338', 'airbus-a330'),            -- A330-800neo
  ('A339', 'airbus-a330'),            -- A330-900neo
  ('A342', 'airbus-a340'),
  ('A343', 'airbus-a340'),
  ('A345', 'airbus-a340'),
  ('A346', 'airbus-a340'),
  ('A359', 'a350'),
  ('A35K', 'a350'),
  ('A388', 'a380'),
  ('A400', 'airbus-a400m-atlas'),

  -- ── Boeing ─────────────────────────────────────────────────────────────────
  ('B703', 'boeing-707'),
  ('B712', 'boeing-717'),
  ('B721', 'boeing-727'),
  ('B722', 'boeing-727'),
  ('B731', 'b737'),
  ('B732', 'b737'),
  ('B733', 'b737'),
  ('B734', 'b737'),
  ('B735', 'b737'),
  ('B736', 'b737'),
  ('B737', 'b737'),
  ('B738', 'b737'),
  ('B739', 'b737'),
  ('B37M', 'boeing-737-max'),
  ('B38M', 'boeing-737-max'),
  ('B39M', 'boeing-737-max'),
  ('B3XM', 'boeing-737-max'),
  ('B741', 'b747'),
  ('B742', 'b747'),
  ('B743', 'b747'),
  ('B744', 'b747'),
  ('B74S', 'b747'),
  ('B748', 'boeing-747-8'),
  ('B752', 'boeing-757'),
  ('B753', 'boeing-757'),
  ('B762', 'boeing-767'),
  ('B763', 'boeing-767'),
  ('B764', 'boeing-767'),
  ('B772', 'boeing-777'),
  ('B773', 'boeing-777'),
  ('B77L', 'boeing-777'),
  ('B77W', 'boeing-777'),
  ('B778', 'boeing-777'),
  ('B779', 'boeing-777'),
  ('B788', 'boeing-787-dreamliner'),
  ('B789', 'boeing-787-dreamliner'),
  ('B78X', 'boeing-787-dreamliner'),

  -- ── Autres avions de ligne et régionaux ────────────────────────────────────
  ('AT43', 'atr-42'),
  ('AT44', 'atr-42'),
  ('AT45', 'atr-42'),
  ('AT46', 'atr-42'),
  ('AT72', 'atr-72'),
  ('AT73', 'atr-72'),
  ('AT75', 'atr-72'),
  ('AT76', 'atr-72'),
  ('E170', 'embraer-e-jet-family'),
  ('E75L', 'embraer-e-jet-family'),
  ('E75S', 'embraer-e-jet-family'),
  ('E190', 'embraer-e-jet-family'),
  ('E195', 'embraer-e-jet-family'),
  ('E290', 'embraer-e-jet-family'),   -- à vérifier : E2, fiche E-Jet commune ?
  ('E295', 'embraer-e-jet-family'),   -- à vérifier : E2, fiche E-Jet commune ?
  ('DH8A', 'de-havilland-canada-dash-8'),
  ('DH8B', 'de-havilland-canada-dash-8'),
  ('DH8C', 'de-havilland-canada-dash-8'),
  ('DH8D', 'de-havilland-canada-dash-8'),
  ('SF34', 'saab-340'),
  ('L410', 'let-l-410-turbolet'),
  ('F100', 'fokker-100'),
  ('F27',  'fokker-f27-friendship'),
  ('F28',  'fokker-f28-fellowship'),
  ('C919', 'comac-c919'),
  ('DC10', 'mcdonnell-douglas-dc-10'),
  ('MD11', 'mcdonnell-douglas-md-11'),
  ('MD81', 'mcdonnell-douglas-md-80'),
  ('MD82', 'mcdonnell-douglas-md-80'),
  ('MD83', 'mcdonnell-douglas-md-80'),
  ('MD87', 'mcdonnell-douglas-md-80'),
  ('MD88', 'mcdonnell-douglas-md-80'),
  ('MD90', 'mcdonnell-douglas-md-80'),
  ('DC93', 'mcdonnell-douglas-dc-9'),
  ('DC95', 'mcdonnell-douglas-dc-9'),
  ('DC86', 'douglas-dc-8'),
  ('DC87', 'douglas-dc-8'),
  ('L101', 'lockheed-l-1011-tristar'),
  ('CONC', 'concorde'),
  ('DC3',  'dc3'),
  ('AN12', 'antonov-an-12'),
  ('AN24', 'antonov-an-24'),
  ('AN26', 'antonov-an-26'),
  ('AN30', 'antonov-an-30'),
  ('AN32', 'antonov-an-32'),
  ('A124', 'antonov-an-124-ruslan'),
  ('A225', 'antonov-an-225-mriya'),
  ('IL62', 'ilyushin-il-62'),
  ('IL76', 'ilyushin-il-76'),
  ('IL96', 'ilyushin-il-96'),
  ('T154', 'tupolev-tu-154'),
  ('T204', 'tupolev-tu-204'),

  -- ── Aviation légère ────────────────────────────────────────────────────────
  ('C172', 'cessna-172'),

  -- ── Militaires et collection ───────────────────────────────────────────────
  ('RFAL', 'rafale'),
  ('MIR2', 'mirage-2000'),            -- à vérifier
  ('F16',  'f16'),
  ('EUFI', 'eurofighter-typhoon'),
  ('C130', 'lockheed-c-130-hercules'),
  ('C17',  'boeing-c-17-globemaster-iii'),
  ('E3TF', 'boeing-e-3-sentry'),
  ('E3CF', 'boeing-e-3-sentry'),
  ('P8',   'boeing-p-8-poseidon'),
  ('A10',  'fairchild-republic-a-10-thunderbolt-ii'),
  ('F35',  'lockheed-martin-f-35-lightning-ii'),
  ('F15',  'mcdonnell-douglas-f-15-eagle'),
  ('TOR',  'panavia-tornado'),
  ('HAWK', 'bae-systems-hawk'),
  ('L39',  'aero-l-39-albatros'),
  ('V22',  'bell-boeing-v-22-osprey'),
  ('B52',  'boeing-b-52-stratofortress'),
  ('SPIT', 'spitfire'),
  ('P51',  'p51'),
  ('HURI', 'hurricane'),
  ('JU52', 'junkers-ju-52'),
  ('B17',  'boeing-b-17-flying-fortress'),
  ('B25',  'north-american-b-25-mitchell'),
  ('LANC', 'avro-lancaster'),

  -- ── Hélicoptères ───────────────────────────────────────────────────────────
  ('R22',  'robinson-r22'),
  ('R44',  'robinson-r44'),
  ('AS50', 'eurocopter-as350-ecureuil'),
  ('EC20', 'eurocopter-ec120-colibri'),
  ('EC35', 'eurocopter-ec135'),
  ('EC45', 'eurocopter-ec145'),
  ('EC55', 'eurocopter-ec155'),
  ('EC75', 'airbus-helicopters-h175'),
  ('EC25', 'eurocopter-ec225-super-puma'),
  ('AS32', 'eurocopter-as332-super-puma'),
  ('AS65', 'eurocopter-as365-dauphin'),
  ('PUMA', 'aerospatiale-sa-330-puma'),
  ('GAZL', 'aerospatiale-gazelle'),
  ('ALO2', 'aerospatiale-alouette-ii'),
  ('ALO3', 'aerospatiale-alouette-iii'),
  ('TIGR', 'eurocopter-tiger'),
  ('NH90', 'nhindustries-nh90'),
  ('A109', 'agustawestland-aw109'),
  ('A119', 'agustawestland-aw119-koala'),
  ('A139', 'agustawestland-aw139'),
  ('A169', 'agustawestland-aw169'),
  ('EH10', 'agustawestland-aw101'),
  ('B06',  'bell-206'),
  ('B407', 'bell-407'),
  ('B412', 'bell-412'),
  ('B212', 'bell-212'),
  ('B429', 'bell-429-globalranger'),
  ('S76',  'sikorsky-s-76'),
  ('S92',  'sikorsky-s-92'),
  ('H60',  'sikorsky-uh-60-black-hawk'),
  ('H47',  'boeing-ch-47-chinook'),
  ('H64',  'boeing-ah-64-apache'),
  ('MI8',  'mil-mi-8'),
  ('MI24', 'mil-mi-24')
) AS v (icao_type, aircraft_id)
-- Seulement les avions présents dans le catalogue
JOIN public.aircraft a ON a.id = v.aircraft_id
ON CONFLICT (icao_type) DO UPDATE
  SET aircraft_id = EXCLUDED.aircraft_id, match_kind = 'exact', type_name = NULL;

-- ── Codes reliés à un avion de la même famille (migration 006) ──────────────
-- La carte affiche type_name (le vrai type) et « Voir la fiche … (même famille) ».
UPDATE public.aircraft_icao_types AS t
SET match_kind = 'family', type_name = f.type_name
FROM (VALUES
  ('A319', 'Airbus A319')
) AS f (icao_type, type_name)
WHERE t.icao_type = f.icao_type;

COMMIT;

-- Vérification : nombre de codes par avion (à relire après exécution)
SELECT a.name,
       string_agg(t.icao_type || CASE WHEN t.match_kind = 'family' THEN ' (famille)' ELSE '' END,
                  ', ' ORDER BY t.icao_type) AS codes
FROM public.aircraft_icao_types t
JOIN public.aircraft a ON a.id = t.aircraft_id
GROUP BY a.name
ORDER BY a.name;
