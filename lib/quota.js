/**
 * lib/quota.js — limite d'analyses de photos (protège le quota Gemini)
 *
 * Serveur uniquement (appelé par app/api/identifier/route.js).
 *
 * Chaque analyse est comptée dans la table identify_usage (migration 008),
 * par la fonction SQL consume_identify_quota, appelée avec la clé
 * service_role : ce n'est pas une donnée d'utilisateur, seulement un
 * compteur anonyme, que personne d'autre ne peut lire ni écrire.
 *
 * Qui est compté :
 *   - visiteur sans compte : son adresse IP (tous les téléphones d'un même
 *     Wi-Fi partagent la même, d'où des limites assez larges) ;
 *   - compte : son identifiant.
 * Jamais en clair : on enregistre une empreinte HMAC-SHA256 salée avec le
 * secret RATE_LIMIT_SALT, effacée après 24 h. L'adresse IP n'est jamais
 * écrite dans la base ni dans les journaux.
 *
 * Si Supabase ne répond pas (ou si RATE_LIMIT_SALT manque) : un visiteur est
 * refusé (on protège le quota), un compte passe (avertissement en console).
 */

import 'server-only';
import { createHmac } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

export const LIMITS = {
  visitor: { hour: 15, day: 50 },
  account: { hour: 30, day: 100 },
};

/**
 * Adresse IP du visiteur. Sur Vercel, x-forwarded-for est rempli par la
 * plateforme (première adresse = celle du visiteur) ; en local : ::1.
 */
function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip')?.trim() || 'inconnue';
}

/**
 * Compte une analyse si la limite le permet.
 * @param {Request} request
 * @param {string | null} userId  identifiant du compte, null pour un visiteur
 * @returns {Promise<{ allowed: true }
 *   | { allowed: false, reason: 'quota', retryAfter: number }
 *   | { allowed: false, reason: 'unavailable' }>}
 */
export async function consumeIdentifyQuota(request, userId) {
  const isVisitor = !userId;
  const limits = isVisitor ? LIMITS.visitor : LIMITS.account;
  const unavailable = isVisitor ? { allowed: false, reason: 'unavailable' } : { allowed: true };

  const salt = process.env.RATE_LIMIT_SALT;
  const supabase = createAdminClient();
  if (!salt || !supabase) {
    console.warn('[quota] RATE_LIMIT_SALT ou SUPABASE_SERVICE_ROLE_KEY absente : limite non vérifiée.');
    return unavailable;
  }

  const subject = isVisitor ? `ip:${clientIp(request)}` : `compte:${userId}`;
  const keyHash = createHmac('sha256', salt).update(subject).digest('hex');

  const { data, error } = await supabase.rpc('consume_identify_quota', {
    p_key_hash: keyHash,
    p_hour_limit: limits.hour,
    p_day_limit: limits.day,
  });

  if (error || typeof data?.allowed !== 'boolean') {
    // Jamais l'adresse IP ni l'empreinte dans le journal
    console.warn('[quota] compteur Supabase indisponible :', error?.message ?? 'réponse inattendue');
    return unavailable;
  }
  if (data.allowed) return { allowed: true };
  return { allowed: false, reason: 'quota', retryAfter: data.retry_after_s ?? 3600 };
}

/** « 12 min », « 2 h », « 1 h 30 » : attente lisible pour l'utilisateur. */
export function formatWait(seconds) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}
