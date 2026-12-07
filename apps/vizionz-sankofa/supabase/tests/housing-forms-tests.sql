-- HOME-ARP form RLS, locking, versioning, and restricted answers. Fake clients only.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

CREATE SCHEMA IF NOT EXISTS vs_test;
CREATE OR REPLACE FUNCTION vs_test.ok(cond boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', label; END IF;
  RAISE NOTICE 'PASS: %', label;
END $$;
CREATE OR REPLACE FUNCTION vs_test.login(p_uid uuid, p_email text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'email', p_email, 'role', 'authenticated')::text, false);
$$;

SELECT vs_test.ok((SELECT ami_30[1] = 21100 AND ami_50[1] = 35150 AND fmr[1] = 1009
  FROM vs_ami_fmr_limits WHERE area_key = 'bernalillo' AND limit_year = 2026),
  'Bernalillo 2026 limits match the Albuquerque MSA row');
SELECT vs_test.ok((SELECT ami_30[1] = 18450 AND median_income = 92200 AND staff_editable = false
  FROM vs_ami_fmr_limits WHERE area_key = 'lea'),
  'Lea County is seeded from the published sheet');

SET ROLE authenticated;
SELECT vs_test.login('00000000-0000-0000-0000-0000000000a1', 'test.operator@example.test');
SELECT vs_test.ok(vs_housing_start_case('00000000-0000-0000-0000-000000000001', 'homeless_prevention', 'bernalillo') IS NOT NULL,
  'operator can open a housing case');

-- Case id for client 001.
SELECT set_config('vs_test.case', (
  SELECT id::text FROM vs_housing_cases WHERE participant_id = '00000000-0000-0000-0000-000000000001' AND status = 'open'
), false);

SELECT vs_test.ok(vs_housing_open_form(current_setting('vs_test.case')::uuid, 'rrhp_application') IS NOT NULL,
  'operator can open the application');
SELECT set_config('vs_test.form', (
  SELECT id::text FROM vs_housing_forms WHERE participant_id = '00000000-0000-0000-0000-000000000001' AND form_key = 'rrhp_application'
), false);

SELECT vs_housing_save_draft(current_setting('vs_test.form')::uuid, '{"head_name":"Test Client 001","phone":"505-555-0101"}'::jsonb, '{}'::jsonb);
SELECT vs_test.ok((SELECT answers->>'head_name' = 'Test Client 001' FROM vs_housing_forms WHERE id = current_setting('vs_test.form')::uuid),
  'draft stores the household name');

DO $$ BEGIN
  PERFORM vs_housing_save_draft(current_setting('vs_test.form')::uuid, '{"ssn":"000-00-0000"}'::jsonb, '{}'::jsonb);
  RAISE EXCEPTION 'FAIL: SSN was accepted onto a form';
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'PASS: SSN is refused on the form';
END $$;

SELECT vs_test.login('00000000-0000-0000-0000-0000000000d1', 'test.leadership@example.test');
SELECT vs_test.ok((SELECT count(*) FROM vs_housing_forms) >= 1, 'leadership can read forms');
DO $$ BEGIN
  PERFORM vs_housing_save_draft(current_setting('vs_test.form')::uuid, '{"head_name":"changed"}'::jsonb, '{}'::jsonb);
  RAISE EXCEPTION 'FAIL: leadership saved a form';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: leadership cannot change a form';
END $$;

SELECT vs_test.login('00000000-0000-0000-0000-0000000000c2', 'test.cm.b@example.test');
SELECT vs_test.ok((SELECT count(*) FROM vs_housing_cases) = 0, 'case manager B cannot see case manager A caseload');
DO $$ BEGIN
  PERFORM vs_housing_save_draft(current_setting('vs_test.form')::uuid, '{"head_name":"hijack"}'::jsonb, '{}'::jsonb);
  RAISE EXCEPTION 'FAIL: other case manager saved the form';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: case manager B cannot write case manager A form';
END $$;

SELECT vs_test.login('00000000-0000-0000-0000-0000000000c1', 'test.cm.a@example.test');
SELECT vs_test.ok((SELECT count(*) FROM vs_housing_cases) = 1, 'case manager A sees their housing case');
SELECT vs_housing_save_draft(
  current_setting('vs_test.form')::uuid,
  '{"head_name":"Test Client 001"}'::jsonb,
  '{"fleeing_dv":true,"note":"restricted test fact"}'::jsonb);
SELECT vs_test.ok(vs_housing_read_restricted(current_setting('vs_test.form')::uuid)->>'note' = 'restricted test fact',
  'assigned case manager can read a restricted answer');

SELECT vs_test.login('00000000-0000-0000-0000-0000000000a1', 'test.operator@example.test');
DO $$ BEGIN
  PERFORM vs_housing_read_restricted(current_setting('vs_test.form')::uuid);
  RAISE EXCEPTION 'FAIL: operator read a restricted answer';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'PASS: operator cannot read a restricted answer';
END $$;
SELECT vs_test.ok(NOT EXISTS (SELECT 1 FROM vs_housing_forms WHERE answers::text LIKE '%restricted test fact%'),
  'restricted text is not stored on the open form');

SELECT vs_test.login('00000000-0000-0000-0000-0000000000e1', 'test.exec@example.test');
SELECT vs_test.ok(vs_housing_read_restricted(current_setting('vs_test.form')::uuid)->>'note' = 'restricted test fact',
  'executive can read a restricted answer');

SELECT vs_test.login('00000000-0000-0000-0000-0000000000c1', 'test.cm.a@example.test');
SELECT vs_test.ok(vs_housing_sign(
  current_setting('vs_test.form')::uuid, 'staff', 'Test CaseMgr A',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
) = 'draft', 'one signature leaves the form a draft');
SELECT vs_test.ok(vs_housing_sign(
  current_setting('vs_test.form')::uuid, 'client', 'Test Client 001',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
) = 'signed', 'the last required signature locks the form');
DO $$ BEGIN
  PERFORM vs_housing_save_draft(current_setting('vs_test.form')::uuid, '{"head_name":"overwrite"}'::jsonb, '{}'::jsonb);
  RAISE EXCEPTION 'FAIL: signed form was overwritten';
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'PASS: a signed form cannot be overwritten';
END $$;

SELECT set_config('vs_test.revised', vs_housing_revise(current_setting('vs_test.form')::uuid)::text, false);
SELECT vs_test.ok((SELECT status = 'signed' AND version = 1 FROM vs_housing_forms WHERE id = current_setting('vs_test.form')::uuid),
  'the signed version stays signed');
SELECT vs_test.ok((SELECT status = 'draft' AND version = 2 AND supersedes_id = current_setting('vs_test.form')::uuid
  FROM vs_housing_forms WHERE id = current_setting('vs_test.revised')::uuid),
  'a new version is a draft and points at the signed form');
SELECT vs_test.ok(vs_housing_read_restricted(current_setting('vs_test.revised')::uuid)->>'note' = 'restricted test fact',
  'the new version keeps the restricted answer');

RESET ROLE;
SELECT vs_test.ok(NOT EXISTS (
  SELECT 1 FROM vs_audit_log
  WHERE table_name = 'vs_housing_signatures' AND after_json::text LIKE '%iVBORw0KGgo%'
), 'the audit log does not store the signature image');
SELECT vs_test.ok(NOT EXISTS (
  SELECT 1 FROM vs_audit_log WHERE after_json::text LIKE '%restricted test fact%'
), 'the audit log does not store restricted answer text');
SELECT vs_test.ok(EXISTS (
  SELECT 1 FROM vs_audit_log WHERE table_name = 'vs_housing_forms' AND action = 'UPDATE' AND record_id = current_setting('vs_test.form')
), 'signing is written to the audit log');

SET ROLE authenticated;
SELECT vs_test.login('00000000-0000-0000-0000-0000000000d1', 'test.leadership@example.test');
SELECT vs_test.ok((SELECT count(*) FROM vs_dashboard_activity(8)) >= 1, 'leadership can read who did what, without the stored row');
SELECT vs_test.ok((SELECT actor_email IS NOT NULL AND action IS NOT NULL FROM vs_dashboard_activity(1) LIMIT 1),
  'the activity feed names the actor and the action');
RESET ROLE;

-- Duplication of benefits needs the landlord and both client signatures.
SELECT vs_test.ok((SELECT signature_slots = '["landlord","client","client_2"]'::jsonb AND optional_slots = '[]'::jsonb
  FROM vs_housing_form_templates WHERE form_key = 'duplication_of_benefits'),
  'duplication of benefits requires landlord, client, and second client');
SELECT vs_test.login('00000000-0000-0000-0000-0000000000c1', 'test.cm.a@example.test');
SET ROLE authenticated;
SELECT vs_test.ok(vs_housing_open_form(current_setting('vs_test.case')::uuid, 'duplication_of_benefits') IS NOT NULL,
  'case manager can open duplication of benefits');
SELECT set_config('vs_test.dob', (
  SELECT id::text FROM vs_housing_forms WHERE participant_id = '00000000-0000-0000-0000-000000000001' AND form_key = 'duplication_of_benefits'
), false);
SELECT vs_test.ok(vs_housing_sign(
  current_setting('vs_test.dob')::uuid, 'landlord', 'Test Landlord',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
) = 'draft', 'duplication of benefits stays a draft after the landlord signs');
SELECT vs_test.ok(vs_housing_sign(
  current_setting('vs_test.dob')::uuid, 'client', 'Test Client 001',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
) = 'draft', 'duplication of benefits stays a draft until the second client signs');
SELECT vs_test.ok(vs_housing_sign(
  current_setting('vs_test.dob')::uuid, 'client_2', 'Test Second Client',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
) = 'signed', 'duplication of benefits locks once the landlord and both clients have signed');
RESET ROLE;
