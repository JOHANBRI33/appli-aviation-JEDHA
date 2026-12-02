/**
 * app/api/ciel/route.js
 *
 * GET /api/ciel?lat=44.83&lon=-0.72 → avions en vol à environ 50 km
 * (données adsb.lol, voir lib/adsb.js).
 *
 * 🔒  CONNEXION OBLIGATOIRE : le quota d'adsb.lol est limité. La route
 * vérifie la session elle-même (lib/auth.js), sans compter sur proxy.js.
 *
 * 📍  POSITION DE L'UTILISATEUR : reçue ici seulement, arrondie à environ
 * 5 km avant d'être envoyée à adsb.lol, jamais enregistrée ni écrite dans
 * les journaux.
 *
 * Réponse 200 : { now, center, radiusKm, aircraft: [...] } ; chaque avion a
 *   un champ catalogue = { id, name, rarity, match, typeName } (table
 *   aircraft_icao_types) ou null ; match = 'family' si la fiche est celle
 *   d'un avion de la même famille (A319 → Airbus A320).
 *   now = heure des données d'adsb.lol (ms), pour « Mis à jour il y a X s ».
 * Erreurs : { error } avec 400, 401 (pas connecté), 429 (+ retryAfter en
 *   secondes), 502 (accès à adsb.lol refusé ou bloqué, ou panne : le message
 *   dit lequel), 504 (adsb.lol ne répond pas).
 */

import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { FlightsError, getFlightsAround } from '@/lib/adsb';
import { getIcaoTypeMap } from '@/lib/codes-oaci';

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Connexion obligatoire pour voir les avions en vol.' },
      { status: 401 }
    );
  }

  const params = request.nextUrl.searchParams;
  const lat = Number(params.get('lat'));
  const lon = Number(params.get('lon'));
  // Number('') vaut 0 : on vérifie aussi que les paramètres existent
  const valid = params.get('lat') && params.get('lon')
    && Number.isFinite(lat) && Number.isFinite(lon)
    && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!valid) {
    return NextResponse.json({ error: 'Position invalide.' }, { status: 400 });
  }

  try {
    // Les deux lectures sont indépendantes : lancées en même temps
    const [data, byIcaoType] = await Promise.all([
      getFlightsAround(lat, lon),
      getIcaoTypeMap(),
    ]);

    // Chaque avion reçoit sa fiche du catalogue ({ id, name, rarity }) si
    // son code de type OACI est connu, sinon null
    const aircraft = data.aircraft.map(plane => ({
      ...plane,
      catalogue: (plane.icaoType && byIcaoType[plane.icaoType]) || null,
    }));

    // Réponse propre à l'utilisateur : jamais gardée par un cache partagé
    return NextResponse.json({ ...data, aircraft }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof FlightsError) {
      const headers = error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : undefined;
      return NextResponse.json(
        { error: error.message, retryAfter: error.retryAfter },
        { status: error.status, headers }
      );
    }
    // Erreur imprévue : message générique (sans la position dans les journaux)
    console.error('[api/ciel] erreur inattendue :', error?.message);
    return NextResponse.json(
      { error: 'Impossible de charger les avions en vol pour le moment.' },
      { status: 500 }
    );
  }
}
