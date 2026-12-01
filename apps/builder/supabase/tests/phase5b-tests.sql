-- YAKINI BUILDER · Phase 5b "Move to my accounts": site_runtime_links + hand-off functions. FAKE data.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

-- ---------------------------------------------------------------- no client writes, no direct calls
SET ROLE authenticated;
SELECT bt.login('a0000000-0000-0000-0000-0000000000a1'); -- owner A
DO $$
DECLARE v_site uuid;
BEGIN
  SELECT site_id INTO v_site FROM builder.site_runtime_links LIMIT 1;
  PERFORM bt.ok(v_site IS NOT NULL, 'owner A reads own site_runtime_links row');
  PERFORM bt.ok((SELECT count(*) FROM builder.site_runtime_links WHERE tenant_id = 'bbbbbbbb-0000-0000-0000-000000000001') = 0, 'owner A sees no other tenant''s runtime link');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.site_runtime_links SET served_by = 'client_account' WHERE site_id = %L$q$, v_site)), 'owners cannot change which project serves a site directly');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.site_runtime_links SET handoff_steps = '{}' WHERE site_id = %L$q$, v_site)), 'owners cannot edit checklist steps directly');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.site_runtime_links (site_id, tenant_id) SELECT id, tenant_id FROM builder.sites LIMIT 1$q$), 'owners cannot insert runtime links');
  PERFORM bt.ok(bt.raises(format($q$DELETE FROM builder.site_runtime_links WHERE site_id = %L$q$, v_site)), 'owners cannot delete runtime links');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_handoff_step(%L, null, 'hosting_account', true, 'owner')$q$, v_site)), 'signed-in users cannot call set_handoff_step');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_site_runtime(%L, null, 'yakini', null, null, null)$q$, v_site)), 'signed-in users cannot call set_site_runtime');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.record_runtime_config_export(%L, null, 'owner')$q$, v_site)), 'signed-in users cannot call record_runtime_config_export');
  PERFORM bt.ok(bt.raises($q$UPDATE builder.domains SET status = 'active'$q$), 'owners cannot mark their domain active directly');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.domains (tenant_id, site_id, hostname, kind) SELECT tenant_id, id, 'sneaky.example.com', 'custom' FROM builder.sites LIMIT 1$q$), 'owners cannot add domains directly');
END $$;
SELECT bt.login('a0000000-0000-0000-0000-0000000000a2'); -- editor A
DO $$ BEGIN
  PERFORM bt.ok((SELECT count(*) FROM builder.site_runtime_links) = 0, 'editors cannot read runtime links');
  PERFORM bt.ok((SELECT count(*) FROM builder.domains) = 0, 'editors cannot read domain rows');
END $$;
SELECT bt.login('b0000000-0000-0000-0000-0000000000b1'); -- owner B
DO $$ BEGIN
  PERFORM bt.ok((SELECT count(*) FROM builder.site_runtime_links WHERE tenant_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 0, 'owner B cannot read tenant A runtime links');
END $$;
RESET ROLE;
SET ROLE anon;
SELECT bt.logout();
DO $$ BEGIN
  PERFORM bt.ok(bt.visible('site_runtime_links') <= 0, 'anon reads no runtime links');
END $$;
RESET ROLE;

-- ---------------------------------------------------------------- the functions (server role)
SET ROLE service_role;
DO $$
DECLARE v_t uuid := gen_random_uuid(); v_s uuid := gen_random_uuid(); v_user uuid := 'a0000000-0000-0000-0000-0000000000a1'; steps jsonb; l record;
BEGIN
  INSERT INTO builder.tenants (id, name, kit_id, status) VALUES (v_t, 'Move Test', 'service', 'active');
  INSERT INTO builder.sites (id, tenant_id, slug, kit_id, draft_doc) VALUES (v_s, v_t, 'draft-movetest01', 'service', '{"schemaVersion":1}');

  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_handoff_step(%L, null, 'access_confirmed', true, 'owner')$q$, v_s)), 'only an operator confirms access');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_handoff_step(%L, null, 'access_confirmed', true, 'operator')$q$, v_s)), 'access can''t be confirmed before the owner steps');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_handoff_step(%L, null, 'password', true, 'owner')$q$, v_s)), 'unknown steps are refused');

  steps := builder.set_handoff_step(v_s, v_user, 'hosting_account', true, 'owner');
  PERFORM bt.ok(steps ? 'hosting_account', 'the first tick creates the runtime link row');
  PERFORM bt.ok((SELECT served_by FROM builder.site_runtime_links WHERE site_id = v_s) = 'yakini', 'a new site is served by Yakini by default');
  PERFORM builder.set_handoff_step(v_s, v_user, 'database_account', true, 'owner');
  PERFORM builder.set_handoff_step(v_s, v_user, 'added_yakini', true, 'owner');

  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_site_runtime(%L, null, 'client_account', 'team_x', 'prj_x', 'db_x')$q$, v_s)), 'moving needs a signed agreement (R12)');
  UPDATE builder.tenants SET agreement_signed_at = now() WHERE id = v_t;
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_site_runtime(%L, null, 'client_account', 'team_x', 'prj_x', 'db_x')$q$, v_s)), 'moving needs the operator''s access check');
  PERFORM builder.set_handoff_step(v_s, v_user, 'access_confirmed', true, 'operator');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_site_runtime(%L, null, 'client_account', 'team_x', null, 'db_x')$q$, v_s)), 'moving needs the hosting project reference');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_site_runtime(%L, null, 'client_account', 'team x;drop', 'prj_x', 'db_x')$q$, v_s)), 'references are plain identifiers only');

  steps := builder.set_handoff_step(v_s, v_user, 'database_account', false, 'owner');
  PERFORM bt.ok(NOT (steps ? 'access_confirmed'), 'unticking an owner step clears the operator check');
  PERFORM builder.set_handoff_step(v_s, v_user, 'database_account', true, 'owner');
  PERFORM builder.set_handoff_step(v_s, v_user, 'access_confirmed', true, 'operator');

  PERFORM builder.set_site_runtime(v_s, v_user, 'client_account', 'team_x', 'prj_x', 'db_x');
  SELECT * INTO l FROM builder.site_runtime_links WHERE site_id = v_s;
  PERFORM bt.ok(l.served_by = 'client_account' AND l.hosting_project_ref = 'prj_x' AND l.database_project_ref = 'db_x', 'the serving project is recorded');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_handoff_step(%L, null, 'hosting_account', false, 'owner')$q$, v_s)), 'the checklist is locked once moved');

  PERFORM builder.set_site_runtime(v_s, v_user, 'yakini', null, null, null);
  SELECT * INTO l FROM builder.site_runtime_links WHERE site_id = v_s;
  PERFORM bt.ok(l.served_by = 'yakini' AND l.hosting_project_ref IS NULL, 'moving back to Yakini (the rollback plan) always works');

  PERFORM builder.record_runtime_config_export(v_s, v_user, 'operator');
  PERFORM bt.ok((SELECT count(*) FROM builder.audit_log WHERE target_id = v_s::text AND action = 'handoff.step') = 7, 'every checklist change is audited');
  PERFORM bt.ok((SELECT count(*) FROM builder.audit_log WHERE target_id = v_s::text AND action = 'runtime.serve') = 2, 'every serving change is audited');
  PERFORM bt.ok((SELECT count(*) FROM builder.audit_log WHERE target_id = v_s::text AND action = 'export.create' AND details->>'kind' = 'runtime_config') = 1, 'settings-file downloads are audited');
  PERFORM bt.ok(bt.raises(format($q$INSERT INTO builder.site_runtime_links (site_id, tenant_id, served_by) VALUES (gen_random_uuid(), %L, 'client_account')$q$, v_t)), 'client_account rows always carry both project references');

  UPDATE builder.sites SET takedown_at = now(), takedown_kind = 'operator' WHERE id = v_s;
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.set_handoff_step(%L, null, 'hosting_account', true, 'owner')$q$, v_s)), 'a paused site can''t change its checklist');
END $$;
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'ALL PHASE 5B TESTS PASSED'; END $$;
