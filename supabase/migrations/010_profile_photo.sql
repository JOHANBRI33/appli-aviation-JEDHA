-- 010_profile_photo.sql — photo de profil, visible uniquement par son propriétaire
--
-- Dans « Mon compte », l'utilisateur peut remplacer son avatar par sa propre
-- photo. Elle n'est visible QUE par lui (rond « Mon compte », carte
-- d'identité) : le classement et tout ce que voient les autres n'utilisent
-- jamais la photo, seulement l'avatar ou l'initiale.
--
--   - fichier : bucket privé « profile-photos », un seul fichier par
--     utilisateur, toujours au même chemin <user_id>/photo.webp (remplacé
--     sur place). Réduit dans le navigateur à un carré de 512 px ;
--   - colonne profiles.photo_path : ce chemin, ou null. Aucun autre compte
--     ne peut la lire : pas de droit SELECT sur la colonne, le propriétaire
--     la lit avec la fonction my_profile_photo_path() ;
--   - affichage par adresse signée valable 1 h (lib/auth.js) ;
--   - « Supprimer ma photo » et « Supprimer mon compte » effacent le fichier.
--
-- À exécuter dans l'éditeur SQL de Supabase, après 003 (indépendante de 008
-- et 009). Tout est dans une transaction : si une instruction échoue, rien
-- ne change.

BEGIN;

-- ── Colonne ──────────────────────────────────────────────────────────────────
-- Le chemin ne peut être que celui de l'utilisateur lui-même.
ALTER TABLE public.profiles
  ADD COLUMN photo_path text
  CONSTRAINT profiles_photo_path_own CHECK (photo_path IS NULL OR photo_path = id::text || '/photo.webp');

COMMENT ON COLUMN public.profiles.photo_path IS
  'Photo de profil dans le bucket profile-photos (<id>/photo.webp), visible uniquement par son propriétaire';

-- Modifiable (la politique UPDATE existante limite à son propre profil).
-- Volontairement AUCUN « GRANT SELECT (photo_path) » : les autres comptes
-- ne peuvent pas la lire (un select('*') sur profiles échoue déjà).
GRANT UPDATE (photo_path) ON public.profiles TO authenticated;

-- Le propriétaire lit SON chemin, et seulement le sien
CREATE FUNCTION public.my_profile_photo_path()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT photo_path FROM public.profiles WHERE id = (select auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION public.my_profile_photo_path() FROM public, anon;
GRANT  EXECUTE ON FUNCTION public.my_profile_photo_path() TO authenticated;

-- ── Storage : bucket privé « profile-photos » ───────────────────────────────
-- 5 Mo maximum (la photo réduite pèse environ 30 à 80 Ko). WebP, ou JPEG
-- pour les navigateurs qui ne savent pas produire de WebP.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('profile-photos', 'profile-photos', false, 5242880, ARRAY['image/webp', 'image/jpeg'])
ON CONFLICT (id) DO UPDATE
  SET public             = EXCLUDED.public,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Chacun ne lit, n'envoie, ne remplace et ne supprime QUE son propre
-- fichier, au chemin exact <user_id>/photo.webp. UPDATE est nécessaire pour
-- remplacer la photo (envoi avec upsert).
CREATE POLICY "photo de profil lisible par son propriétaire"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'profile-photos' AND name = (select auth.uid())::text || '/photo.webp');

CREATE POLICY "photo de profil envoyée par son propriétaire"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'profile-photos' AND name = (select auth.uid())::text || '/photo.webp');

CREATE POLICY "photo de profil remplacée par son propriétaire"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'profile-photos' AND name = (select auth.uid())::text || '/photo.webp')
  WITH CHECK (bucket_id = 'profile-photos' AND name = (select auth.uid())::text || '/photo.webp');

CREATE POLICY "photo de profil supprimée par son propriétaire"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'profile-photos' AND name = (select auth.uid())::text || '/photo.webp');

COMMIT;
