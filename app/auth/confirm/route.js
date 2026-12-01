/**
 * app/auth/confirm/route.js — retour du lien de confirmation reçu par email
 *
 * Après l'inscription, Supabase envoie un mail dont le lien arrive ici.
 * On échange le contenu du lien contre une session (l'utilisateur est alors
 * connecté), puis on l'envoie sur son Hangar.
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
import { safeNextPath, RESET_COOKIE } from '@/lib/redirection'

// Types de lien gérés ici : inscription, et réinitialisation du mot de passe
const ACCEPTED_TYPES = new Set(['email', 'signup', 'recovery'])

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const code = searchParams.get('code')
  const next = safeNextPath(searchParams.get('suivant'))

  const supabase = await createClient()
  let error = null

  if (tokenHash && ACCEPTED_TYPES.has(type)) {
    ;({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }))
  } else if (code) {
    ;({ error } = await supabase.auth.exchangeCodeForSession(code))
  } else {
    error = { message: 'lien incomplet' }
  }

  const cookieStore = await cookies()
  const isReset = type === 'recovery' || cookieStore.has(RESET_COOKIE)
  cookieStore.delete(RESET_COOKIE)

  if (error) {
    console.warn('/auth/confirm : lien refusé :', error.message)
    // Lien expiré, déjà utilisé ou ouvert dans un autre navigateur
    redirect(isReset ? '/connexion?erreur=lien-mot-de-passe' : '/connexion?erreur=lien')
  }

  redirect(isReset ? '/nouveau-mot-de-passe' : next)
}
