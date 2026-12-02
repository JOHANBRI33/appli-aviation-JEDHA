-- 008_identify_quota.sql — limite d'analyses de photos (quota Gemini)
--
-- On peut identifier un avion sans compte. Pour protéger le quota Gemini,
-- /api/identifier compte les analyses de chaque visiteur et de chaque compte :
--   - visiteur : 15 par heure, 50 par 24 h (plusieurs téléphones d'un même
--     Wi-Fi partagent la même adresse IP, d'où des limites assez larges) ;
--   - compte   : 30 par heure, 100 par 24 h.
-- Les limites sont dans lib/quota.js et passées à la fonction.
--
-- Données personnelles : la table ne contient JAMAIS d'adresse IP ni
-- d'identifiant de compte en clair, seulement une empreinte HMAC-SHA256
-- salée (secret RATE_LIMIT_SALT, côté serveur), impossible à inverser sans
-- ce secret. Chaque ligne est effacée après 24 h.
--
-- Accès : RLS activée sans aucune politique, et fonction réservée à
-- service_role. Ni anon ni authenticated ne peuvent lire, écrire ou appeler.
--
-- À exécuter dans l'éditeur SQL de Supabase, après 007.

create table public.identify_usage (
  key_hash   text        not null check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

comment on table public.identify_usage is
  'Une ligne par analyse de photo : empreinte salée de l''IP ou du compte, effacée après 24 h (lib/quota.js).';

create index identify_usage_key_created_idx on public.identify_usage (key_hash, created_at);
create index identify_usage_created_idx on public.identify_usage (created_at);

alter table public.identify_usage enable row level security;
revoke all on public.identify_usage from anon, authenticated;

-- Compte une analyse si la limite le permet, en une seule opération.
-- Renvoie { "allowed": true } ou { "allowed": false, "retry_after_s": 1234 }.
create or replace function public.consume_identify_quota(
  p_key_hash   text,
  p_hour_limit integer,
  p_day_limit  integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour        integer;
  v_day         integer;
  v_oldest_hour timestamptz;
  v_oldest_day  timestamptz;
begin
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'empreinte invalide';
  end if;

  -- Une seule analyse comptée à la fois pour une même empreinte : deux
  -- photos envoyées en même temps ne peuvent pas dépasser la limite.
  perform pg_advisory_xact_lock(hashtextextended(p_key_hash, 0));

  -- Effacement automatique : rien n'est gardé plus de 24 h
  delete from public.identify_usage where created_at < now() - interval '24 hours';

  select count(*) filter (where created_at > now() - interval '1 hour'),
         count(*),
         min(created_at) filter (where created_at > now() - interval '1 hour'),
         min(created_at)
    into v_hour, v_day, v_oldest_hour, v_oldest_day
    from public.identify_usage
   where key_hash = p_key_hash;

  -- Attente : jusqu'à ce que la plus ancienne analyse sorte de la fenêtre
  if v_day >= p_day_limit then
    return jsonb_build_object('allowed', false, 'retry_after_s',
      greatest(1, ceil(extract(epoch from v_oldest_day + interval '24 hours' - now()))::integer));
  end if;
  if v_hour >= p_hour_limit then
    return jsonb_build_object('allowed', false, 'retry_after_s',
      greatest(1, ceil(extract(epoch from v_oldest_hour + interval '1 hour' - now()))::integer));
  end if;

  insert into public.identify_usage (key_hash) values (p_key_hash);
  return jsonb_build_object('allowed', true);
end;
$$;

revoke execute on function public.consume_identify_quota(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_identify_quota(text, integer, integer) to service_role;
