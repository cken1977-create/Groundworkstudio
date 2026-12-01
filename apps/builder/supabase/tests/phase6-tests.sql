-- YAKINI BUILDER · Phase 6 "Download my site": exports + export functions. FAKE data.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

-- ---------------------------------------------------------------- no client writes, no direct calls
SET ROLE authenticated;
SELECT bt.login('a0000000-0000-0000-0000-0000000000a1'); -- owner A
DO $$
DECLARE v_site uuid; v_exp uuid;
BEGIN
  SELECT site_id, id INTO v_site, v_exp FROM builder.exports LIMIT 1;
  PERFORM bt.ok(v_exp IS NOT NULL, 'owner A reads own export rows');
  PERFORM bt.ok((SELECT count(*) FROM builder.exports WHERE tenant_id = 'bbbbbbbb-0000-0000-0000-000000000001') = 0, 'owner A sees no other tenant''s exports');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.exports (tenant_id, site_id, includes, tier) SELECT tenant_id, id, '{site_file,images,html,app}', 'full' FROM builder.sites LIMIT 1$q$), 'owners cannot insert exports (the plan gate can''t be skipped)');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.exports SET expires_at = now() + interval '1 year' WHERE id = %L$q$, v_exp)), 'owners cannot stretch a download''s expiry');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.exports SET tier = 'full' WHERE id = %L$q$, v_exp)), 'owners cannot upgrade a download');
  PERFORM bt.ok(bt.raises(format($q$DELETE FROM builder.exports WHERE id = %L$q$, v_exp)), 'owners cannot delete export rows');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.start_site_export(%L, null, 'owner', true)$q$, v_site)), 'signed-in users cannot call start_site_export');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.finish_site_export(%L, 'x', 1, 'x', 1, 1, 0)$q$, v_exp)), 'signed-in users cannot call finish_site_export');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.fail_site_export(%L, 'x')$q$, v_exp)), 'signed-in users cannot call fail_site_export');
  PERFORM bt.ok(bt.raises(format($q$SELECT * FROM builder.record_export_download(%L, %L, null, 'owner')$q$, v_exp, v_site)), 'signed-in users cannot call record_export_download');
  PERFORM bt.ok(bt.raises($q$SELECT builder.expire_site_exports()$q$), 'signed-in users cannot call expire_site_exports');
END $$;
SELECT bt.login('a0000000-0000-0000-0000-0000000000a2'); -- editor A
DO $$ BEGIN
  PERFORM bt.ok((SELECT count(*) FROM builder.exports) = 0, 'editors cannot read export rows');
END $$;
SELECT bt.login('b0000000-0000-0000-0000-0000000000b1'); -- owner B
DO $$ BEGIN
  PERFORM bt.ok((SELECT count(*) FROM builder.exports WHERE tenant_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 0, 'owner B cannot read tenant A exports');
END $$;
RESET ROLE;
SET ROLE anon;
SELECT bt.logout();
DO $$ BEGIN
  PERFORM bt.ok(bt.visible('exports') <= 0, 'anon reads no exports');
END $$;
RESET ROLE;

-- ---------------------------------------------------------------- the functions (server role)
SET ROLE service_role;
DO $$
DECLARE v_t uuid := gen_random_uuid(); v_s uuid := gen_random_uuid(); v_user uuid := 'a0000000-0000-0000-0000-0000000000a1';
        v_e uuid; v_e2 uuid; v_exp timestamptz; r record; i int;
BEGIN
  INSERT INTO builder.tenants (id, name, kit_id, status) VALUES (v_t, 'Export Test', 'service', 'trial');
  INSERT INTO builder.sites (id, tenant_id, slug, kit_id, draft_doc) VALUES (v_s, v_t, 'draft-exporttest1', 'service', '{"schemaVersion":1}');

  -- The plan gate (blocking): no plan, no full download for an owner.
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.start_site_export(%L, %L, 'owner', true)$q$, v_s, v_user)), 'an owner with no plan cannot start a full download');
  v_e := builder.start_site_export(v_s, v_user, 'owner', false);
  SELECT * INTO r FROM builder.exports WHERE id = v_e;
  PERFORM bt.ok(r.tier = 'content' AND r.includes = array['site_file','images'] AND r.status = 'building', 'an owner with no plan gets the content download (site file + photos)');
  PERFORM bt.ok(r.expires_at IS NULL, 'no expiry until the file is stored');
  v_e2 := builder.start_site_export(v_s, v_user, 'operator', true);
  PERFORM bt.ok((SELECT tier FROM builder.exports WHERE id = v_e2) = 'full', 'an operator can make a full download for any tenant');
  PERFORM builder.fail_site_export(v_e2, 'render');
  PERFORM bt.ok((SELECT status FROM builder.exports WHERE id = v_e2) = 'failed', 'a failed build is marked failed');

  UPDATE builder.tenants SET status = 'active' WHERE id = v_t;
  v_e2 := builder.start_site_export(v_s, v_user, 'owner', true);
  PERFORM bt.ok((SELECT tier FROM builder.exports WHERE id = v_e2) = 'full', 'a paying owner gets the full download');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.exports (tenant_id, site_id, includes, tier) SELECT tenant_id, id, '{site_file,images}', 'full' FROM builder.sites LIMIT 1$q$), 'a full row always has the pages and website folder');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.exports (tenant_id, site_id, includes, tier) SELECT tenant_id, id, '{site_file,html}', 'content' FROM builder.sites LIMIT 1$q$), 'a content row never has the pages');

  -- Ready: right path only, 24-hour expiry.
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.finish_site_export(%L, 'other/place.zip', 10, repeat('a', 64), 3, 1, 0)$q$, v_e)), 'the file must sit at <tenant>/<export>.zip');
  v_exp := builder.finish_site_export(v_e, v_t::text || '/' || v_e::text || '.zip', 2048, repeat('a', 64), 4, 1, 2);
  SELECT * INTO r FROM builder.exports WHERE id = v_e;
  PERFORM bt.ok(r.status = 'ready' AND r.bytes = 2048 AND r.photo_count = 1 AND r.left_out_count = 2, 'a stored file is ready with its counts');
  PERFORM bt.ok(abs(extract(epoch FROM (r.expires_at - now())) - 86400) < 60, 'a download expires 24 hours after it is ready');
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.finish_site_export(%L, %L, 2048, repeat('a', 64), 4, 1, 2)$q$, v_e, v_t::text || '/' || v_e::text || '.zip')), 'a ready export cannot be finished twice');

  -- Download clicks: audited, counted, only this site, only within 24 hours.
  SELECT * INTO r FROM builder.record_export_download(v_e, v_s, v_user, 'owner');
  PERFORM bt.ok(r.storage_path = v_t::text || '/' || v_e::text || '.zip' AND r.tier = 'content', 'a download click returns the file path and kind');
  PERFORM bt.ok((SELECT download_count FROM builder.exports WHERE id = v_e) = 1, 'download clicks are counted');
  PERFORM bt.ok(bt.raises(format($q$SELECT * FROM builder.record_export_download(%L, gen_random_uuid(), null, 'owner')$q$, v_e)), 'an export only downloads from its own site');
  PERFORM bt.ok(bt.raises(format($q$SELECT * FROM builder.record_export_download(%L, %L, null, 'owner')$q$, v_e2, v_s)), 'an export still building cannot be downloaded');
  UPDATE builder.exports SET expires_at = now() - interval '1 minute' WHERE id = v_e;
  PERFORM bt.ok(bt.raises(format($q$SELECT * FROM builder.record_export_download(%L, %L, null, 'owner')$q$, v_e, v_s)), 'after 24 hours the link no longer works');
  PERFORM bt.ok((SELECT download_count FROM builder.exports WHERE id = v_e) = 1, 'a late click is not counted');

  -- Daily limit: 5 per site per day (3 made above).
  PERFORM builder.start_site_export(v_s, v_user, 'owner', false);
  PERFORM builder.start_site_export(v_s, v_user, 'owner', false);
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.start_site_export(%L, null, 'owner', false)$q$, v_s)), 'at most 5 downloads per site per day');

  -- Audit: one entry per download made and per download click.
  PERFORM bt.ok((SELECT count(*) FROM builder.audit_log WHERE target_id = v_s::text AND action = 'export.create' AND details->>'kind' = 'site') = 5, 'every download made is audited');
  PERFORM bt.ok((SELECT count(*) FROM builder.audit_log WHERE target_id = v_s::text AND action = 'export.download') = 1, 'every download click is audited');

  -- Tidy-up marks old ready rows expired and never deletes.
  UPDATE builder.exports SET status = 'ready', storage_path = v_t::text || '/' || id::text || '.zip', bytes = 1, sha256 = repeat('b', 64), expires_at = now() - interval '1 hour' WHERE site_id = v_s AND status = 'building';
  i := (SELECT count(*) FROM builder.exports WHERE site_id = v_s);
  PERFORM bt.ok(builder.expire_site_exports() >= 3, 'old ready downloads are marked expired');
  PERFORM bt.ok((SELECT count(*) FROM builder.exports WHERE site_id = v_s) = i, 'tidy-up never deletes a row');

  UPDATE builder.sites SET takedown_at = now(), takedown_kind = 'operator' WHERE id = v_s;
  PERFORM bt.ok(bt.raises(format($q$SELECT builder.start_site_export(%L, null, 'owner', false)$q$, v_s)), 'a paused site can''t make a download');
END $$;
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'ALL PHASE 6 TESTS PASSED'; END $$;
