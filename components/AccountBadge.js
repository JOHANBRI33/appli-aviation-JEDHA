/**
 * components/AccountBadge.js — Server Component
 *
 * Contenu du rond « Mon compte » de la barre du haut (TopNav, ordinateur) :
 * la photo, l'avatar ou l'initiale de l'utilisateur connecté (components/Avatar.js),
 * ou l'icône habituelle pour un visiteur sans compte.
 *
 * Lit la session (cookies) : app/layout.js le place dans un <Suspense>, avec
 * l'icône en attendant. TopNav est un Client Component : il le reçoit tout
 * fait, par la prop `account`.
 */

import { connection } from 'next/server';
import Avatar from '@/components/Avatar';
import { CircleUserIcon } from '@/components/icons';
import { getCurrentUser, getMyProfile, getMyProfilePhotoUrl } from '@/lib/auth';

export default async function AccountBadge({ size = 36 }) {
  // Calculé à chaque requête (session), jamais à l'avance
  await connection();
  const user = await getCurrentUser();
  const profile = user ? await getMyProfile(user.id).catch(() => null) : null;
  if (!profile) return <CircleUserIcon className="h-7 w-7" />;

  // Sa propre photo : visible de lui seul, ce rond n'est montré qu'à lui
  const photoUrl = await getMyProfilePhotoUrl();
  return <Avatar photoUrl={photoUrl} avatar={profile.avatar} username={profile.username} size={size} />;
}
