/**
 * app/auth/confirm/route.js — retour des liens email et de la connexion OAuth
 *
 * Après l'inscription, Supabase envoie un mail dont le lien arrive ici.
 * Pour Google, Supabase renvoie également le code OAuth vers cette route.
 * On échange le contenu du lien contre une session (l'utilisateur est alors
 * connecté), puis on l'envoie sur son Hangar, ou sur la page notée par
 * signUp dans le cookie NEXT_COOKIE (ex. /photo?reprise=1 : l'avion qu'un
 * visiteur voulait garder est alors ajouté à son Hangar).
 *
 * Même chose pour « Mot de passe oublié » : le lien ouvre la session, puis
 * l'écran /nouveau-mot-de-passe (type=recovery, ou cookie RESET_COOKIE posé
 * par requestPasswordReset quand le lien est au format ?code=…).
 *
 * Deux formes de lien sont acceptées :
 *   - ?token_hash=…&type=email : modèle d'email personnalisé (recommandé),
 *     marche même si le mail est ouvert sur un autre appareil ;
 *   - ?code=… : modèle d'email par défaut de Supabase (PKCE), ne marche que
 *     dans le navigateur qui a servi à s'inscrire.
 */

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { safeNextPath, GOOGLE_OAUTH_COOKIE, NEXT_COOKIE, RESET_COOKIE } from '@/lib/redirection'
import { chooseUsernameUrl, getCurrentUser, getMyProfile } from '@/lib/auth'

// Types de lien email gérés ici : inscription et réinitialisation du mot de passe
const ACCEPTED_TYPES = new Set(['email', 'signup', 'recovery'])

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const code = searchParams.get('code')
  // Page de retour : paramètre du lien, sinon cookie posé par signUp,
  // toujours vérifiée (chemin interne seulement)
  const cookieStore = await cookies()
  const next = safeNextPath(searchParams.get('suivant') ?? cookieStore.get(NEXT_COOKIE)?.value)
  const isGoogleAuth = cookieStore.has(GOOGLE_OAUTH_COOKIE)
  cookieStore.delete(NEXT_COOKIE)
  cookieStore.delete(GOOGLE_OAUTH_COOKIE)

  const supabase = await createClient()
  let error = null

  if (searchParams.has('error')) {
    error = { message: 'connexion OAuth refusée' }
  } else if (tokenHash && ACCEPTED_TYPES.has(type)) {
    ;({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }))
  } else if (code) {
    ;({ error } = await supabase.auth.exchangeCodeForSession(code))
  } else {
    error = { message: 'lien incomplet' }
  }

  const isReset = type === 'recovery' || cookieStore.has(RESET_COOKIE)
  cookieStore.delete(RESET_COOKIE)

  if (error) {
    console.warn('/auth/confirm : lien refusé :', error.message)
    // Lien expiré, déjà utilisé ou ouvert dans un autre navigateur
    redirect(isReset
      ? '/connexion?erreur=lien-mot-de-passe'
      : isGoogleAuth
        ? '/connexion?erreur=google'
        : '/connexion?erreur=lien')
  }

  if (isReset) redirect('/nouveau-mot-de-passe')

  if (isGoogleAuth) {
    const user = await getCurrentUser()
    if (!user) redirect('/connexion?erreur=google')
    if (!(await getMyProfile(user.id))) redirect(chooseUsernameUrl(next))
  }

  redirect(next)
}
