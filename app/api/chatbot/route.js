/**
 * app/api/chatbot/route.js
 *
 * POST /api/chatbot { message, aircraftName } → { reply }
 * Le « Copilote » de la fiche avion : la question part au workflow n8n
 * (Webhook), qui répond avec Claude (Anthropic) et peut lire le Hangar de
 * l'utilisateur (vues du schéma chatbot, rôle n8n_reader en lecture seule).
 *
 * 🔒  CONNEXION OBLIGATOIRE, vérifiée ici (lib/auth.js), sans compter sur
 * proxy.js. L'identifiant envoyé à n8n (userId) vient de la SESSION, jamais
 * du navigateur : n8n lit le Hangar de cet identifiant-là, l'IA ne peut pas
 * le choisir. Un userId glissé dans la demande du navigateur est ignoré.
 *
 * 🔑  Le Webhook n8n est protégé par un secret partagé (en-tête
 * x-flighthunter-secret) : variables N8N_CHATBOT_URL et N8N_CHATBOT_SECRET,
 * serveur uniquement (.env.local, et Vercel pour la mise en ligne).
 *
 * Erreurs : { error } avec 400 (question vide ou trop longue), 401 (pas
 * connecté), 502 (n8n a répondu en erreur), 503 (Copilote pas configuré),
 * 504 (n8n trop lent).
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

const MAX_MESSAGE = 500;      // caractères d'une question
const MAX_AIRCRAFT_NAME = 120;
const TIMEOUT_MS = 30_000;    // Claude + Wikipédia peuvent prendre ~10 s

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Connecte-toi pour discuter avec le Copilote.' },
      { status: 401 }
    );
  }

  const url = process.env.N8N_CHATBOT_URL;
  const secret = process.env.N8N_CHATBOT_SECRET;
  if (!url || !secret) {
    console.error('[api/chatbot] N8N_CHATBOT_URL ou N8N_CHATBOT_SECRET manquant');
    return NextResponse.json({ error: 'Le Copilote n’est pas disponible pour le moment.' }, { status: 503 });
  }

  // Seuls deux champs sont lus dans la demande du navigateur
  const body = await request.json().catch(() => ({}));
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const aircraftName = typeof body.aircraftName === 'string' ? body.aircraftName.trim().slice(0, MAX_AIRCRAFT_NAME) : '';
  if (!message) {
    return NextResponse.json({ error: 'Écris ta question.' }, { status: 400 });
  }
  if (message.length > MAX_MESSAGE) {
    return NextResponse.json({ error: `Ta question est trop longue (${MAX_MESSAGE} caractères au plus).` }, { status: 400 });
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-flighthunter-secret': secret },
      // userId : lu dans la session ci-dessus, jamais dans la demande
      body: JSON.stringify({ message, aircraftName: aircraftName || null, userId: user.id }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!response.ok) {
      // Code seulement : ni la question, ni l'identifiant dans les journaux
      console.error('[api/chatbot] n8n a répondu', response.status);
      return NextResponse.json({ error: 'Le Copilote n’a pas pu répondre. Réessaie dans un instant.' }, { status: 502 });
    }
    const data = await response.json().catch(() => null);
    const reply = typeof data?.output === 'string' ? data.output.trim() : '';
    if (!reply) {
      return NextResponse.json({ error: 'Le Copilote n’a pas pu répondre. Réessaie dans un instant.' }, { status: 502 });
    }
    return NextResponse.json({ reply }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      return NextResponse.json({ error: 'Le Copilote met trop de temps à répondre. Réessaie.' }, { status: 504 });
    }
    console.error('[api/chatbot] erreur inattendue :', error?.message);
    return NextResponse.json({ error: 'Le Copilote n’a pas pu répondre. Réessaie dans un instant.' }, { status: 502 });
  }
}
