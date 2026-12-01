-- YAKINI BUILDER · Phase 6: "Download my site" (docs/spec/phase-6.md). Repo only: Clarence applies it.
--
-- Builds on the Phase 0 `exports` table and the private `site-exports` bucket (24-hour signed
-- links, owner/operator reads only). Adds what Phase 6 needs: which kind of download a row is
-- (content for any owner, full for paying owners), its 24-hour expiry once ready, download counts,
-- and server-only functions that apply the plan gate, the daily limit and the audit log in one
-- step. The signed link itself is never stored: the server signs a fresh one, capped at the row's
-- expiry, each time the owner clicks Download (R11: no bearer links sit in the database).

-- ---------------------------------------------------------------- the table
alter table builder.exports drop constraint if exists exports_includes_check;
alter table builder.exports add constraint exports_includes_check
  check (includes <@ array['site_file','images','html','app']::text[] and cardinality(includes) >= 1);

alter table builder.exports
  add column if not exists tier text not null default 'content' check (tier in ('content','full')),
  add column if not exists actor_kind text check (actor_kind is null or actor_kind in ('owner','operator')),
  add column if not exists file_count int check (file_count is null or file_count >= 0),
  add column if not exists photo_count int check (photo_count is null or photo_count >= 0),
  add column if not exists left_out_count int check (left_out_count is null or left_out_count >= 0),
  add column if not exists ready_at timestamptz,
  add column if not exists download_count int not null default 0 check (download_count >= 0),
  add column if not exists last_downloaded_at timestamptz;

-- A full download always has the pages and the website folder; a content one never does.
alter table builder.exports drop constraint if exists exports_tier_includes;
alter table builder.exports add constraint exports_tier_includes check (
  (tier = 'full' and includes @> array['html','app']::text[]) or (tier = 'content' and not (includes && array['html','app']::text[])));
-- A ready export has its file, size, fingerprint and expiry.
alter table builder.exports drop constraint if exists exports_ready_complete;
alter table builder.exports add constraint exports_ready_complete check (
  status <> 'ready' or (storage_path is not null and bytes is not null and sha256 is not null and expires_at is not null));

create index if not exists exports_site_created_idx on builder.exports (site_id, created_at desc);

-- RLS is unchanged from Phase 0: owners of the tenant and operators may read their rows; nobody
-- writes directly (service role only). Editors see nothing. Re-stated here so it can't drift.
alter table builder.exports enable row level security;
revoke insert, update, delete on builder.exports from anon, authenticated;

-- ---------------------------------------------------------------- start a download (owner or operator)
-- Checks, in order: a known site that isn't deleted or paused; the plan gate (a full download needs
-- a plan; operators may make one for any tenant); at most 5 downloads per site per day.
create or replace function builder.start_site_export(p_site uuid, p_user uuid, p_actor_kind text, p_full boolean)
returns uuid
language plpgsql security definer set search_path = pg_catalog, builder as $$
declare s record; v_id uuid; v_recent int;
begin
  if p_actor_kind not in ('owner','operator') then raise exception 'bad actor'; end if;
  select * into s from builder.sites where id = p_site for update;
  if not found or s.deleted_at is not null then raise exception 'site_not_found' using errcode = 'P0002'; end if;
  if s.takedown_at is not null then raise exception 'taken_down'; end if;
  if p_full and p_actor_kind <> 'operator' and not builder.tenant_has_plan(s.tenant_id) then raise exception 'needs_plan'; end if;
  select count(*) into v_recent from builder.exports where site_id = p_site and created_at > now() - interval '1 day';
  if v_recent >= 5 then raise exception 'too_many'; end if;
  insert into builder.exports (tenant_id, site_id, requested_by, includes, status, tier, actor_kind)
  values (s.tenant_id, p_site, p_user,
          case when p_full then array['site_file','images','html','app'] else array['site_file','images'] end,
          'building', case when p_full then 'full' else 'content' end, p_actor_kind)
  returning id into v_id;
  insert into builder.audit_log (tenant_id, actor_user_id, actor_kind, action, target_id, details)
  values (s.tenant_id, p_user, p_actor_kind, 'export.create', p_site::text,
          jsonb_build_object('kind', 'site', 'export_id', v_id, 'tier', case when p_full then 'full' else 'content' end));
  return v_id;
end $$;

-- ---------------------------------------------------------------- the file is stored: ready for 24 hours
create or replace function builder.finish_site_export(p_export uuid, p_path text, p_bytes bigint, p_sha256 text,
  p_files int, p_photos int, p_left_out int)
returns timestamptz
language plpgsql security definer set search_path = pg_catalog, builder as $$
declare e record; v_exp timestamptz := now() + interval '24 hours';
begin
  select * into e from builder.exports where id = p_export for update;
  if not found then raise exception 'export_not_found' using errcode = 'P0002'; end if;
  if e.status <> 'building' then raise exception 'not_building'; end if;
  if p_path is null or p_path <> e.tenant_id::text || '/' || e.id::text || '.zip' then raise exception 'bad_path'; end if;
  update builder.exports set status = 'ready', storage_path = p_path, bytes = p_bytes, sha256 = p_sha256,
         file_count = p_files, photo_count = p_photos, left_out_count = p_left_out, ready_at = now(), expires_at = v_exp
   where id = p_export;
  return v_exp;
end $$;

create or replace function builder.fail_site_export(p_export uuid, p_code text)
returns void
language plpgsql security definer set search_path = pg_catalog, builder as $$
begin
  update builder.exports set status = 'failed', error_code = left(coalesce(p_code, 'error'), 40)
   where id = p_export and status in ('queued','building');
end $$;

-- ---------------------------------------------------------------- a download click (owner or operator)
-- Only a ready export of this site, within its 24 hours (expire_site_exports marks old rows).
-- Returns the storage path and expiry so the server can sign a link that ends no later.
create or replace function builder.record_export_download(p_export uuid, p_site uuid, p_user uuid, p_actor_kind text)
returns table (storage_path text, expires_at timestamptz, tier text)
language plpgsql security definer set search_path = pg_catalog, builder as $$
declare e record;
begin
  if p_actor_kind not in ('owner','operator') then raise exception 'bad actor'; end if;
  select * into e from builder.exports x where x.id = p_export and x.site_id = p_site for update;
  if not found then raise exception 'export_not_found' using errcode = 'P0002'; end if;
  if e.status = 'expired' or (e.status = 'ready' and e.expires_at <= now()) then raise exception 'expired'; end if;
  if e.status <> 'ready' then raise exception 'not_ready'; end if;
  update builder.exports x set download_count = x.download_count + 1, last_downloaded_at = now() where x.id = p_export;
  insert into builder.audit_log (tenant_id, actor_user_id, actor_kind, action, target_id, details)
  values (e.tenant_id, p_user, p_actor_kind, 'export.download', p_site::text, jsonb_build_object('export_id', e.id, 'tier', e.tier));
  return query select e.storage_path, e.expires_at, e.tier;
end $$;

-- ---------------------------------------------------------------- tidy: mark old links expired (never deletes)
create or replace function builder.expire_site_exports()
returns int
language plpgsql security definer set search_path = pg_catalog, builder as $$
declare n int;
begin
  update builder.exports set status = 'expired' where status = 'ready' and expires_at <= now();
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- grants: server only
do $$
declare f text;
begin
  foreach f in array array[
    'builder.start_site_export(uuid, uuid, text, boolean)',
    'builder.finish_site_export(uuid, text, bigint, text, int, int, int)',
    'builder.fail_site_export(uuid, text)',
    'builder.record_export_download(uuid, uuid, uuid, text)',
    'builder.expire_site_exports()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
