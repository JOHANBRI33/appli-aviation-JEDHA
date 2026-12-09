'use server'

// app/bienvenue/actions.js — fin de la présentation de l'appli
//
// « Commencer » ou « Passer » : on retient que la présentation a été vue
// (cookie INTRO_COOKIE, voir lib/intro.js) puis on ouvre l'accueil.

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { INTRO_COOKIE, INTRO_COOKIE_MAX_AGE } from '@/lib/intro'

export async function finishIntro() {
  ;(await cookies()).set(INTRO_COOKIE, '1', {
    path: '/',
    maxAge: INTRO_COOKIE_MAX_AGE,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  })
  redirect('/')
}
