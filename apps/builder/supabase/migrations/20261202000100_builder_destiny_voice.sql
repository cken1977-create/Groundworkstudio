-- YAKINI BUILDER · Destiny's voice in the Help tab (spec 10.6). Repo only: Clarence applies it.
--
-- 1. ai_runs: a 'voice' run for each Help answer read aloud, with its dollar cost (usd, added in
--    20261128000100). No words or audio are stored; only kind, model, outcome, latency and cost.
-- 2. ai_voice_usd_today(): what voice has cost so far today (UTC), across all tenants. The speak
--    route checks it against AI_VOICE_DAILY_USD_CAP before every answer and refuses if it can't
--    read it (fails closed). Service role only, like ai_image_usd_today().
--
-- Until this is applied, switching voice on does nothing harmful: the spend read fails, so every
-- request is refused ("resting until tomorrow") and nothing is spent.

alter table builder.ai_runs drop constraint if exists ai_runs_kind_check;
alter table builder.ai_runs add constraint ai_runs_kind_check check (kind in ('generate','edit','helper','image','image_check','voice'));

create or replace function builder.ai_voice_usd_today()
returns numeric
language sql stable security definer set search_path = pg_catalog, builder as $$
  select coalesce(sum(r.usd), 0)::numeric
  from builder.ai_runs r
  where r.kind = 'voice'
    and r.created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
$$;
revoke all on function builder.ai_voice_usd_today() from public, anon, authenticated;
grant execute on function builder.ai_voice_usd_today() to service_role;
