-- 009_profile_avatar.sql — avatar choisi par l'utilisateur
--
-- 10 avatars dessinés, dans public/avatars/ (avatar-01.webp à avatar-10.webp).
-- On enregistre seulement le NUMÉRO de l'avatar choisi (1 à 10), ou null
-- tant que l'utilisateur n'en a pas choisi (l'appli affiche alors l'initiale
-- de son pseudo). La liste et les textes alternatifs sont dans lib/avatars.js.
--
-- L'avatar devient, avec le pseudo, la seule information d'un utilisateur
-- visible des autres (classement). Ce n'est pas une photo de la personne.
--
-- À exécuter dans l'éditeur SQL de Supabase (après 003 ; indépendante de 008).
-- Tout est dans une transaction : si une instruction échoue, rien ne change.

BEGIN;

-- ── Colonne ──────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles
  ADD COLUMN avatar smallint
  CONSTRAINT profiles_avatar_range CHECK (avatar BETWEEN 1 AND 10);

COMMENT ON COLUMN public.profiles.avatar IS
  'Numéro de l''avatar choisi (public/avatars/avatar-NN.webp), null = initiale du pseudo';

-- Droits par colonne (comme username, voir 003) : lisible par les comptes,
-- modifiable seulement par son propriétaire (politique UPDATE existante).
GRANT SELECT (avatar) ON public.profiles TO authenticated;
GRANT UPDATE (avatar) ON public.profiles TO authenticated;

-- ── Classement : renvoie aussi l'avatar ─────────────────────────────────────
-- Le type de retour change : il faut supprimer puis recréer la fonction
-- (CREATE OR REPLACE ne peut pas ajouter de colonne au résultat).
-- Corps identique à 003, plus p.avatar. Barème À GARDER IDENTIQUE à
-- lib/points.js : rareté 1 → 10, 2 → 25, 3 → 50, 4 → 100, 5 → 200.
DROP FUNCTION public.get_leaderboard(integer);

CREATE FUNCTION public.get_leaderboard(max_rows integer DEFAULT 50)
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
    sum(CASE a.rarity
          WHEN 1 THEN 10
          WHEN 2 THEN 25
          WHEN 3 THEN 50
          WHEN 4 THEN 100
          WHEN 5 THEN 200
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
