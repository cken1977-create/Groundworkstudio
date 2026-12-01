-- YAKINI BUILDER · Phase 5b: "Move to my accounts" (docs/spec/phase-5.md). Repo only: Clarence applies it.
--
-- Which hosting project serves each site, and the hand-off checklist. The Phase 0 table
-- `runtime_links` keeps its job (a client runtime's call-back secret, service role only), so the
-- per-site serving record is `site_runtime_links`. Only project references live here: never a
-- token, password, key or env value (R11). Writes go through the server-only functions below.

-- ---------------------------------------------------------------- audit actions
alter table builder.audit_log drop constraint audit_log_action_check;
alter table builder.audit_log add constraint audit_log_action_check check (action in (
  'publish','rollback','domain.add','domain.remove','brand.colors.change','override.publish','handoff.start',
  'member.invite','delete.soft','restore','review.approve','review.reject','takedown','takedown.auto_hold',
  'takedown.lift','report.dismiss','report.actioned','share.create','share.revoke','export.create',
  'export.download','forms.csv','today.post','today.clear','fleet.release','fleet.stage','fleet.halt',
  'fleet.rollback','runtime_link.create','runtime_link.rotate','schema.check',
  'unpublish','report.create',
  'billing.change','billing.lapse','billing.plans','indexing.change',
  'billing.promo','billing.promo_claim',
  'handoff.step','runtime.serve'));

-- ---------------------------------------------------------------- the table
create table builder.site_runtime_links (
  site_id uuid primary key references builder.sites(id) on delete cascade,
  tenant_id uuid not null references builder.tenants(id) on delete cascade,
  -- 'yakini': the Builder project serves the site. 'client_account': the client's own project does.
  served_by text not null default 'yakini' check (served_by in ('yakini','client_account')),
  hosting_team_ref text check (hosting_team_ref is null or hosting_team_ref ~ '^[A-Za-z0-9_.-]{1,100}$'),
  hosting_project_ref text check (hosting_project_ref is null or hosting_project_ref ~ '^[A-Za-z0-9_.-]{1,100}$'),
  database_project_ref text check (database_project_ref is null or database_project_ref ~ '^[A-Za-z0-9_.-]{1,100}$'),
  -- { "<step>": "<ISO time>" } for the steps that are done. Keys are checked by set_handoff_step.
  handoff_steps jsonb not null default '{}'::jsonb check (jsonb_typeof(handoff_steps) = 'object'),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_runtime_client_has_project check (served_by <> 'client_account' or (hosting_project_ref is not null and database_project_ref is not null))
);
create index site_runtime_links_tenant_idx on builder.site_runtime_links (tenant_id);

-- RLS: owners of the tenant and operators may read (the same rule as `domains`); nobody writes
-- directly. Editors see nothing.
alter table builder.site_runtime_links enable row level security;
revoke all on builder.site_runtime_links from public, anon, authenticated;
grant select on builder.site_runtime_links to authenticated;
grant all on builder.site_runtime_links to service_role;
create policy site_runtime_links_select on builder.site_runtime_links for select to authenticated
  using (builder.has_role(tenant_id, array['owner']) or builder.is_operator());

-- ---------------------------------------------------------------- tick or untick a checklist step
-- Owner steps: hosting_account, database_account, added_yakini. Operator step: access_confirmed
-- (Yakini checked it really is a member of both accounts). Unticking an owner step also clears
-- the operator's confirmation, so a changed answer is always looked at again.
create or replace function builder.set_handoff_step(p_site uuid, p_user uuid, p_step text, p_done boolean, p_actor_kind text)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, builder as $$
declare s record; l record; steps jsonb;
begin
  if p_actor_kind not in ('owner','operator') then raise exception 'bad actor'; end if;
  if p_step not in ('hosting_account','database_account','added_yakini','access_confirmed') then raise exception 'bad step'; end if;
  if p_step = 'access_confirmed' and p_actor_kind <> 'operator' then raise exception 'operator_only'; end if;
  select * into s from builder.sites where id = p_site for update;
  if not found or s.deleted_at is not null then raise exception 'site_not_found' using errcode = 'P0002'; end if;
  if s.takedown_at is not null then raise exception 'taken_down'; end if;
  insert into builder.site_runtime_links (site_id, tenant_id) values (p_site, s.tenant_id) on conflict (site_id) do nothing;
  select * into l from builder.site_runtime_links where site_id = p_site for update;
  if l.served_by = 'client_account' then raise exception 'already_moved'; end if;
  steps := l.handoff_steps;
  if p_done then
    if p_step = 'access_confirmed' and not (steps ? 'hosting_account' and steps ? 'database_account' and steps ? 'added_yakini') then
      raise exception 'owner_steps_first';
    end if;
    steps := steps || jsonb_build_object(p_step, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  else
    steps := steps - p_step;
    if p_step <> 'access_confirmed' then steps := steps - 'access_confirmed'; end if;
  end if;
  update builder.site_runtime_links set handoff_steps = steps, updated_by = p_user, updated_at = now() where site_id = p_site;
  insert into builder.audit_log (tenant_id, actor_user_id, actor_kind, action, target_id, details)
  values (s.tenant_id, p_user, p_actor_kind, 'handoff.step', p_site::text, jsonb_build_object('step', p_step, 'done', p_done));
  return steps;
end $$;

-- ---------------------------------------------------------------- record which project serves the site (operator)
-- Moving to 'client_account' needs a signed agreement (R12), every checklist step done, and both
-- project references. Moving back to 'yakini' (the rollback plan) is always allowed.
create or replace function builder.set_site_runtime(p_site uuid, p_user uuid, p_served_by text, p_team text, p_project text, p_database text)
returns void
language plpgsql security definer set search_path = pg_catalog, builder as $$
declare s record; t record; l record;
begin
  if p_served_by not in ('yakini','client_account') then raise exception 'bad mode'; end if;
  select * into s from builder.sites where id = p_site for update;
  if not found or s.deleted_at is not null then raise exception 'site_not_found' using errcode = 'P0002'; end if;
  select * into t from builder.tenants where id = s.tenant_id;
  insert into builder.site_runtime_links (site_id, tenant_id) values (p_site, s.tenant_id) on conflict (site_id) do nothing;
  select * into l from builder.site_runtime_links where site_id = p_site for update;
  if p_served_by = 'client_account' then
    if s.takedown_at is not null then raise exception 'taken_down'; end if;
    if t.agreement_signed_at is null then raise exception 'needs_agreement'; end if;
    if not (l.handoff_steps ? 'hosting_account' and l.handoff_steps ? 'database_account'
            and l.handoff_steps ? 'added_yakini' and l.handoff_steps ? 'access_confirmed') then
      raise exception 'checklist_incomplete';
    end if;
    if p_project is null or p_database is null then raise exception 'needs_project'; end if;
    update builder.site_runtime_links set served_by = 'client_account', hosting_team_ref = p_team, hosting_project_ref = p_project,
           database_project_ref = p_database, updated_by = p_user, updated_at = now() where site_id = p_site;
  else
    update builder.site_runtime_links set served_by = 'yakini', hosting_team_ref = null, hosting_project_ref = null,
           database_project_ref = null, updated_by = p_user, updated_at = now() where site_id = p_site;
  end if;
  insert into builder.audit_log (tenant_id, actor_user_id, actor_kind, action, target_id, details)
  values (s.tenant_id, p_user, 'operator', 'runtime.serve', p_site::text,
          jsonb_build_object('served_by', p_served_by, 'from', l.served_by));
end $$;

-- ---------------------------------------------------------------- audit a settings-file download (names only)
create or replace function builder.record_runtime_config_export(p_site uuid, p_user uuid, p_actor_kind text)
returns void
language plpgsql security definer set search_path = pg_catalog, builder as $$
declare s record;
begin
  if p_actor_kind not in ('owner','operator') then raise exception 'bad actor'; end if;
  select * into s from builder.sites where id = p_site;
  if not found or s.deleted_at is not null then raise exception 'site_not_found' using errcode = 'P0002'; end if;
  insert into builder.audit_log (tenant_id, actor_user_id, actor_kind, action, target_id, details)
  values (s.tenant_id, p_user, p_actor_kind, 'export.create', p_site::text, jsonb_build_object('kind', 'runtime_config'));
end $$;

-- ---------------------------------------------------------------- grants: server only
do $$
declare f text;
begin
  foreach f in array array[
    'builder.set_handoff_step(uuid, uuid, text, boolean, text)',
    'builder.set_site_runtime(uuid, uuid, text, text, text, text)',
    'builder.record_runtime_config_export(uuid, uuid, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
