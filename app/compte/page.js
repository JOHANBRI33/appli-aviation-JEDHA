/**
 * app/compte/page.js — Server Component
 *
 * Écran « Mon compte » : pseudo et email de l'utilisateur, « Changer mon mot
 * de passe », « Se déconnecter » et, tout en bas, « Supprimer mon compte »
 * (écran de confirmation /compte/supprimer).
 * Accès : pastille ronde à côté des points sur l'accueil, et icône à droite
 * de la barre du haut sur ordinateur.
 *
 * Connexion obligatoire (requireProfile, en plus du proxy). La session se lit
 * dans un <Suspense> (cacheComponents, voir lib/auth.js).
 *
 * Rond de l'utilisateur, en grand (96 px) dans la carte d'identité : sa
 * photo (visible de lui seul, migration 010), sinon son avatar, sinon son
 * initiale. En dessous : « Ma photo » (ProfilePhoto) et le choix de l'avatar
 * (AvatarPicker, migration 009), qui est ce que voient les autres.
 */

import { Suspense } from 'react';
import { connection } from 'next/server';
import Link from 'next/link';
import SkyBackground from '@/components/SkyBackground';
import LegalFooter from '@/components/LegalFooter';
import BackButton from '@/components/BackButton';
import { ChevronRightIcon, KeyRoundIcon, LogOutIcon, RadarIcon } from '@/components/icons';
import { createClient } from '@/lib/supabase/server';
import { getMyProfilePhotoUrl, requireProfile } from '@/lib/auth';
import Avatar from '@/components/Avatar';
import AvatarPicker from './AvatarPicker';
import ProfilePhoto from './ProfilePhoto';
import { signOut } from '@/app/auth/actions';

export const metadata = { title: 'Mon compte — Flight Hunter' };

export default function ComptePage() {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-3 pb-8 lg:pt-8">
      <SkyBackground />

      <BackButton />

      <header className="pb-5">
        <h1 className="typo-title-lg text-ink">Mon compte</h1>
      </header>

      <Suspense fallback={<p className="typo-body text-ink-muted">Chargement…</p>}>
        <CompteContent />
      </Suspense>

      {/* Liens légaux : mentions légales, confidentialité, CGU, contact */}
      <LegalFooter className="mt-auto pt-10" />
    </main>
  );
}

async function CompteContent() {
  // Calculé à chaque visite (lecture de la session et des cookies)
  await connection();

  const { user, profile } = await requireProfile('/compte');
  const photoUrl = await getMyProfilePhotoUrl();

  // Lien vers l'espace admin, pour les administrateurs seulement (migration 013 ;
  // sans elle, la fonction n'existe pas et le lien ne s'affiche pas)
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc('is_admin');

  return (
    <div className="flex flex-col gap-3">
      {/* Carte d'identité : avatar (ou initiale du pseudo), pseudo et email */}
      <section className="flex items-center gap-4 rounded-lg border border-line bg-surface-raised p-4">
        <Avatar photoUrl={photoUrl} avatar={profile.avatar} username={profile.username} size={96} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="typo-item-title truncate text-ink">{profile.username}</p>
          {user.email && <p className="typo-body-sm truncate text-ink-muted">{user.email}</p>}
        </div>
      </section>

      <ProfilePhoto hasPhoto={Boolean(photoUrl)} />

      <AvatarPicker current={profile.avatar} />

      {/* Changer de mot de passe : même écran que « Mot de passe oublié » */}
      <Link
        href="/nouveau-mot-de-passe"
        className="flex min-h-14 items-center gap-3.5 rounded-lg border border-line bg-surface-raised px-4
                   btn-3d-light btn-fill"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-blue-soft text-brand-blue">
          <KeyRoundIcon className="h-5 w-5" />
        </span>
        <span className="flex-1 font-semibold text-ink">Changer mon mot de passe</span>
        <ChevronRightIcon className="h-5 w-5 text-ink-muted" />
      </Link>

      {isAdmin === true && (
        <Link
          href="/admin"
          className="flex min-h-14 items-center gap-3.5 rounded-lg border border-line bg-surface-raised px-4
                     btn-3d-light btn-fill"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-blue-soft text-brand-blue">
            <RadarIcon className="h-5 w-5" />
          </span>
          <span className="flex-1 font-semibold text-ink">Espace admin</span>
          <ChevronRightIcon className="h-5 w-5 text-ink-muted" />
        </Link>
      )}

      {/* Déconnexion : formulaire qui appelle la Server Action signOut */}
      <form action={signOut} className="pt-3">
        <button
          type="submit"
          className="typo-label flex h-12 w-full items-center justify-center gap-2 rounded-md border border-line
                     bg-surface-raised text-danger btn-gloss-light"
        >
          <LogOutIcon className="h-5 w-5" />
          Se déconnecter
        </button>
      </form>

      {/* Tout en bas, discret : la suppression demande une confirmation sur l'écran suivant */}
      <Link
        href="/compte/supprimer"
        className="typo-body-sm mx-auto mt-6 flex min-h-11 items-center px-3 font-semibold text-danger underline-offset-4 hover:underline"
      >
        Supprimer mon compte
      </Link>
    </div>
  );
}
