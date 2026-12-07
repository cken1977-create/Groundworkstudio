-- VIZIONZ SANKOFA · HOME-ARP Rapid Rehousing and Homeless Prevention forms
--
-- Depends on the pilot-protection migrations:
--   20261017000100 roles and caseload RLS (vs_can_see_participant, vs_can_write_participant)
--   20261017000200 audit trail (vs_audit_log.actor_user_id, vs_log_event)
-- Do not run this file until those are applied. It does not change participants,
-- staff, or the shared audit function.
--
-- Run this whole file as one script. Writes go through the functions below.
-- A signed form cannot be updated. Editing it creates the next version.

DO $$
BEGIN
  IF to_regprocedure('public.vs_can_see_participant(uuid)') IS NULL
     OR to_regprocedure('public.vs_can_write_participant(uuid)') IS NULL
     OR to_regprocedure('public.vs_current_access_role()') IS NULL
     OR to_regprocedure('public.vs_log_event(text,text,text,jsonb)') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'vs_audit_log' AND column_name = 'actor_user_id'
     ) THEN
    RAISE EXCEPTION 'Housing forms need the pilot-protection role and audit migrations (0100 and 0200) first. This file made no changes.';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.vs_housing_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  program_key text NOT NULL DEFAULT 'home_arp_rr_hp',
  assistance_type text NOT NULL CHECK (assistance_type IN ('rapid_rehousing', 'homeless_prevention')),
  county text NOT NULL CHECK (county IN ('bernalillo', 'lea', 'other')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  started_on date,
  ended_on date,
  landlord_name text,
  landlord_phone text,
  landlord_address text,
  unit_address text,
  unit_city text,
  unit_state text,
  unit_zip text,
  bedrooms integer,
  contract_rent numeric(10,2),
  created_by uuid DEFAULT auth.uid(),
  updated_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS vs_housing_cases_one_open
  ON public.vs_housing_cases (participant_id, program_key)
  WHERE status = 'open';

CREATE TABLE IF NOT EXISTS public.vs_housing_form_templates (
  form_key text PRIMARY KEY,
  title text NOT NULL,
  phase integer NOT NULL DEFAULT 1,
  signature_slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  optional_slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS public.vs_housing_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.vs_housing_cases(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  form_key text NOT NULL REFERENCES public.vs_housing_form_templates(form_key),
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'signed')),
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  supersedes_id uuid REFERENCES public.vs_housing_forms(id),
  created_by uuid DEFAULT auth.uid(),
  updated_by uuid DEFAULT auth.uid(),
  signed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, form_key, version)
);

CREATE INDEX IF NOT EXISTS vs_housing_forms_participant_idx
  ON public.vs_housing_forms (participant_id, form_key, version DESC);

CREATE TABLE IF NOT EXISTS public.vs_housing_form_restricted (
  form_id uuid PRIMARY KEY REFERENCES public.vs_housing_forms(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vs_housing_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES public.vs_housing_forms(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  slot text NOT NULL,
  typed_name text NOT NULL,
  signature_image text NOT NULL,
  signed_at timestamptz NOT NULL DEFAULT now(),
  staff_user_id uuid DEFAULT auth.uid(),
  UNIQUE (form_id, slot)
);

CREATE TABLE IF NOT EXISTS public.vs_housing_checklist_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.vs_housing_cases(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  item_key text NOT NULL,
  state text NOT NULL CHECK (state IN ('done', 'missing', 'na')),
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, item_key)
);

CREATE TABLE IF NOT EXISTS public.vs_ami_fmr_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  limit_year integer NOT NULL,
  area_key text NOT NULL,
  area_label text NOT NULL,
  median_income integer,
  ami_30 integer[] NOT NULL,
  ami_50 integer[] NOT NULL,
  fmr integer[] NOT NULL,
  source_note text,
  staff_editable boolean NOT NULL DEFAULT false,
  UNIQUE (limit_year, area_key)
);

INSERT INTO public.vs_housing_form_templates (form_key, title, phase, signature_slots, optional_slots, sort_order) VALUES
  ('rrhp_application', 'RR-HP Application', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 10),
  ('cert_homeless_shelter', 'Homelessness certification — emergency shelter', 1, '["staff"]'::jsonb, '[]'::jsonb, 20),
  ('cert_homeless_rrhp', 'Homelessness certification — rapid rehousing / prevention', 1, '["staff"]'::jsonb, '[]'::jsonb, 30),
  ('self_certification', 'ESG self-certification', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 40),
  ('declaration_no_income', 'Declaration of no income', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 50),
  ('self_declaration_income', 'Self-declaration of income', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 60),
  ('self_declaration_housing', 'Self-declaration of housing status', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 70),
  ('zero_income', 'Certification of zero income', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 80),
  ('zero_assets', 'Certification of zero assets', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 90),
  ('duplication_of_benefits', 'Duplication of benefits', 1, '["landlord","client"]'::jsonb, '["client_2"]'::jsonb, 100),
  ('housing_stability_plan', 'Housing stability plan', 1, '["client","staff"]'::jsonb, '[]'::jsonb, 110),
  ('income_rent_calculator', 'Income and rent calculation', 1, '["staff"]'::jsonb, '[]'::jsonb, 120),
  ('rental_assistance_agreement', 'Rental assistance agreement', 1, '["owner","tenant","agency"]'::jsonb, '[]'::jsonb, 130),
  ('client_file_checklist', 'Client file checklist', 1, '["staff"]'::jsonb, '[]'::jsonb, 140)
ON CONFLICT (form_key) DO UPDATE SET
  title = EXCLUDED.title,
  signature_slots = EXCLUDED.signature_slots,
  optional_slots = EXCLUDED.optional_slots,
  sort_order = EXCLUDED.sort_order;

-- Restricted answers: executives and the assigned case manager only.
CREATE OR REPLACE FUNCTION public.vs_can_see_restricted(p_participant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE public.vs_current_access_role()
    WHEN 'executive' THEN public.vs_can_see_participant(p_participant_id)
    WHEN 'case_manager' THEN public.vs_can_write_participant(p_participant_id)
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION vs_private.housing_reject_sensitive(p jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF p::text ~* '"(ssn|social_security|social_security_number|date_of_birth|dob|medicaid|medicaid_id)"\s*:' THEN
    RAISE EXCEPTION 'Social Security numbers and dates of birth are not stored on the form.'
      USING ERRCODE = 'check_violation';
  END IF;
  IF octet_length(p::text) > 200000 THEN
    RAISE EXCEPTION 'This form is too large to save.' USING ERRCODE = 'check_violation';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION vs_private.housing_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS vs_housing_cases_touch ON public.vs_housing_cases;
CREATE TRIGGER vs_housing_cases_touch BEFORE UPDATE ON public.vs_housing_cases
  FOR EACH ROW EXECUTE FUNCTION vs_private.housing_touch();
DROP TRIGGER IF EXISTS vs_housing_forms_touch ON public.vs_housing_forms;
CREATE TRIGGER vs_housing_forms_touch BEFORE UPDATE ON public.vs_housing_forms
  FOR EACH ROW EXECUTE FUNCTION vs_private.housing_touch();

-- Audit without copying a signature image or restricted answers.
CREATE OR REPLACE FUNCTION vs_private.audit_housing_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_before jsonb;
  v_after jsonb;
  v_id text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN v_before := to_jsonb(OLD); END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN v_after := to_jsonb(NEW); END IF;
  IF v_before IS NOT NULL THEN v_before := v_before - 'signature_image'; END IF;
  IF v_after IS NOT NULL THEN v_after := v_after - 'signature_image'; END IF;
  IF TG_TABLE_NAME = 'vs_housing_form_restricted' THEN
    IF v_before IS NOT NULL THEN v_before := (v_before - 'answers') || jsonb_build_object('answers', '[restricted omitted]'); END IF;
    IF v_after IS NOT NULL THEN v_after := (v_after - 'answers') || jsonb_build_object('answers', '[restricted omitted]'); END IF;
  END IF;
  v_id := coalesce(v_after->>'id', v_before->>'id', v_after->>'form_id', v_before->>'form_id');
  INSERT INTO public.vs_audit_log
    (actor_email, actor_user_id, actor_role, action, table_name, record_id, before_json, after_json)
  VALUES
    (vs_private.audit_actor_email(), auth.uid(), public.vs_current_access_role(),
     TG_OP, TG_TABLE_NAME, v_id, v_before, v_after);
  RETURN NULL;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['vs_housing_cases', 'vs_housing_forms', 'vs_housing_signatures',
    'vs_housing_checklist_marks', 'vs_housing_form_restricted']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS vs_audit_housing ON public.%I', t);
    EXECUTE format('CREATE TRIGGER vs_audit_housing AFTER INSERT OR UPDATE OR DELETE ON public.%I
      FOR EACH ROW EXECUTE FUNCTION vs_private.audit_housing_change()', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_start_case(
  p_participant_id uuid, p_assistance text, p_county text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.vs_can_write_participant(p_participant_id) THEN
    RAISE EXCEPTION 'Not allowed to update this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_assistance NOT IN ('rapid_rehousing', 'homeless_prevention') OR p_county NOT IN ('bernalillo', 'lea', 'other') THEN
    RAISE EXCEPTION 'Choose rapid rehousing or homeless prevention, and a county.' USING ERRCODE = 'check_violation';
  END IF;
  SELECT id INTO v_id FROM public.vs_housing_cases
    WHERE participant_id = p_participant_id AND program_key = 'home_arp_rr_hp' AND status = 'open'
    LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  INSERT INTO public.vs_housing_cases (participant_id, assistance_type, county, started_on)
  VALUES (p_participant_id, p_assistance, p_county, CURRENT_DATE)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_save_case(p_case_id uuid, p_patch jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_participant uuid;
BEGIN
  SELECT participant_id INTO v_participant FROM public.vs_housing_cases WHERE id = p_case_id;
  IF v_participant IS NULL OR NOT public.vs_can_write_participant(v_participant) THEN
    RAISE EXCEPTION 'Not allowed to update this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.vs_housing_cases SET
    assistance_type = CASE WHEN p_patch ? 'assistance_type' THEN p_patch->>'assistance_type' ELSE assistance_type END,
    county = CASE WHEN p_patch ? 'county' THEN p_patch->>'county' ELSE county END,
    status = CASE WHEN p_patch ? 'status' THEN p_patch->>'status' ELSE status END,
    landlord_name = CASE WHEN p_patch ? 'landlord_name' THEN p_patch->>'landlord_name' ELSE landlord_name END,
    landlord_phone = CASE WHEN p_patch ? 'landlord_phone' THEN p_patch->>'landlord_phone' ELSE landlord_phone END,
    landlord_address = CASE WHEN p_patch ? 'landlord_address' THEN p_patch->>'landlord_address' ELSE landlord_address END,
    unit_address = CASE WHEN p_patch ? 'unit_address' THEN p_patch->>'unit_address' ELSE unit_address END,
    unit_city = CASE WHEN p_patch ? 'unit_city' THEN p_patch->>'unit_city' ELSE unit_city END,
    unit_state = CASE WHEN p_patch ? 'unit_state' THEN p_patch->>'unit_state' ELSE unit_state END,
    unit_zip = CASE WHEN p_patch ? 'unit_zip' THEN p_patch->>'unit_zip' ELSE unit_zip END,
    bedrooms = CASE WHEN p_patch ? 'bedrooms' THEN nullif(p_patch->>'bedrooms', '')::integer ELSE bedrooms END,
    contract_rent = CASE WHEN p_patch ? 'contract_rent' THEN nullif(p_patch->>'contract_rent', '')::numeric ELSE contract_rent END,
    started_on = CASE WHEN p_patch ? 'started_on' THEN nullif(p_patch->>'started_on', '')::date ELSE started_on END,
    ended_on = CASE WHEN p_patch ? 'ended_on' THEN nullif(p_patch->>'ended_on', '')::date ELSE ended_on END
  WHERE id = p_case_id;
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_open_form(p_case_id uuid, p_form_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_participant uuid;
  v_id uuid;
  v_version integer;
BEGIN
  SELECT participant_id INTO v_participant FROM public.vs_housing_cases WHERE id = p_case_id;
  IF v_participant IS NULL OR NOT public.vs_can_see_participant(v_participant) THEN
    RAISE EXCEPTION 'Not allowed to view this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vs_housing_form_templates WHERE form_key = p_form_key) THEN
    RAISE EXCEPTION 'That form is not available.' USING ERRCODE = 'check_violation';
  END IF;
  SELECT id INTO v_id FROM public.vs_housing_forms
    WHERE case_id = p_case_id AND form_key = p_form_key
    ORDER BY version DESC LIMIT 1;
  IF v_id IS NOT NULL THEN
    PERFORM public.vs_log_event('view', 'vs_housing_forms', v_id::text, jsonb_build_object('form_key', p_form_key));
    RETURN v_id;
  END IF;
  IF NOT public.vs_can_write_participant(v_participant) THEN
    RAISE EXCEPTION 'Not allowed to update this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_version := 1;
  INSERT INTO public.vs_housing_forms (case_id, participant_id, form_key, version, status, answers)
  VALUES (p_case_id, v_participant, p_form_key, v_version, 'draft', '{}'::jsonb)
  RETURNING id INTO v_id;
  PERFORM public.vs_log_event('view', 'vs_housing_forms', v_id::text, jsonb_build_object('form_key', p_form_key));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_save_draft(
  p_form_id uuid, p_answers jsonb, p_restricted jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_participant uuid;
  v_status text;
  v_answers jsonb;
BEGIN
  SELECT participant_id, status INTO v_participant, v_status FROM public.vs_housing_forms WHERE id = p_form_id;
  IF v_participant IS NULL OR NOT public.vs_can_write_participant(v_participant) THEN
    RAISE EXCEPTION 'Not allowed to update this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_status = 'signed' THEN
    RAISE EXCEPTION 'This form is signed and locked. Start a new version to change it.' USING ERRCODE = 'check_violation';
  END IF;
  v_answers := coalesce(p_answers, '{}'::jsonb)
    - 'fleeing_dv' - 'housing_status_dv' - 'self_cert_fleeing_dv';
  IF NOT public.vs_can_see_restricted(v_participant) AND v_answers->>'category' = 'fleeing' THEN
    v_answers := v_answers - 'category';
  END IF;
  PERFORM vs_private.housing_reject_sensitive(v_answers);
  PERFORM vs_private.housing_reject_sensitive(coalesce(p_restricted, '{}'::jsonb));
  UPDATE public.vs_housing_forms SET answers = v_answers WHERE id = p_form_id;
  IF public.vs_can_see_restricted(v_participant) THEN
    INSERT INTO public.vs_housing_form_restricted (form_id, participant_id, answers)
    VALUES (p_form_id, v_participant, coalesce(p_restricted, '{}'::jsonb))
    ON CONFLICT (form_id) DO UPDATE SET answers = EXCLUDED.answers, updated_at = now();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_read_restricted(p_form_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_participant uuid;
  v_answers jsonb;
BEGIN
  SELECT participant_id INTO v_participant FROM public.vs_housing_forms WHERE id = p_form_id;
  IF v_participant IS NULL OR NOT public.vs_can_see_restricted(v_participant) THEN
    RAISE EXCEPTION 'Not allowed to view this answer' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT answers INTO v_answers FROM public.vs_housing_form_restricted WHERE form_id = p_form_id;
  PERFORM public.vs_log_event('view', 'vs_housing_form_restricted', p_form_id::text,
    jsonb_build_object('restricted', true));
  RETURN coalesce(v_answers, '{}'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_sign(
  p_form_id uuid, p_slot text, p_typed_name text, p_image text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_participant uuid;
  v_status text;
  v_key text;
  v_required jsonb;
  v_optional jsonb;
  v_name text := btrim(coalesce(p_typed_name, ''));
BEGIN
  SELECT participant_id, status, form_key INTO v_participant, v_status, v_key
    FROM public.vs_housing_forms WHERE id = p_form_id;
  IF v_participant IS NULL OR NOT public.vs_can_write_participant(v_participant) THEN
    RAISE EXCEPTION 'Not allowed to update this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_status = 'signed' THEN
    RAISE EXCEPTION 'This form is signed and locked. Start a new version to change it.' USING ERRCODE = 'check_violation';
  END IF;
  SELECT signature_slots, optional_slots INTO v_required, v_optional
    FROM public.vs_housing_form_templates WHERE form_key = v_key;
  IF NOT (v_required ? p_slot OR v_optional ? p_slot) THEN
    RAISE EXCEPTION 'That signature does not belong on this form.' USING ERRCODE = 'check_violation';
  END IF;
  IF v_name = '' OR length(v_name) > 120 THEN
    RAISE EXCEPTION 'Type the signer’s name.' USING ERRCODE = 'check_violation';
  END IF;
  IF p_image IS NULL OR p_image NOT LIKE 'data:image/png;base64,%' OR length(p_image) > 180000 THEN
    RAISE EXCEPTION 'Draw a signature before signing.' USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO public.vs_housing_signatures (form_id, participant_id, slot, typed_name, signature_image)
  VALUES (p_form_id, v_participant, p_slot, v_name, p_image)
  ON CONFLICT (form_id, slot) DO UPDATE
    SET typed_name = EXCLUDED.typed_name, signature_image = EXCLUDED.signature_image,
        signed_at = now(), staff_user_id = auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(v_required) AS required(slot)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.vs_housing_signatures s WHERE s.form_id = p_form_id AND s.slot = required.slot
    )
  ) THEN
    UPDATE public.vs_housing_forms SET status = 'signed', signed_at = now() WHERE id = p_form_id;
    RETURN 'signed';
  END IF;
  RETURN 'draft';
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_revise(p_form_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row public.vs_housing_forms%ROWTYPE;
  v_new uuid;
  v_restricted jsonb;
BEGIN
  SELECT * INTO v_row FROM public.vs_housing_forms WHERE id = p_form_id;
  IF v_row.id IS NULL OR NOT public.vs_can_write_participant(v_row.participant_id) THEN
    RAISE EXCEPTION 'Not allowed to update this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_row.status <> 'signed' THEN
    RAISE EXCEPTION 'Only a signed form starts a new version.' USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO public.vs_housing_forms
    (case_id, participant_id, form_key, version, status, answers, supersedes_id)
  VALUES
    (v_row.case_id, v_row.participant_id, v_row.form_key, v_row.version + 1, 'draft', v_row.answers, v_row.id)
  RETURNING id INTO v_new;
  -- Copy restricted answers even when this caller cannot read them, so a
  -- new version does not drop them. The caller still cannot select the row.
  SELECT answers INTO v_restricted FROM public.vs_housing_form_restricted WHERE form_id = p_form_id;
  IF v_restricted IS NOT NULL THEN
    INSERT INTO public.vs_housing_form_restricted (form_id, participant_id, answers)
    VALUES (v_new, v_row.participant_id, v_restricted);
  END IF;
  RETURN v_new;
END $$;

CREATE OR REPLACE FUNCTION public.vs_housing_set_mark(p_case_id uuid, p_item_key text, p_state text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_participant uuid;
BEGIN
  IF p_state NOT IN ('done', 'missing', 'na') OR length(coalesce(p_item_key, '')) = 0 OR length(p_item_key) > 80 THEN
    RAISE EXCEPTION 'That checklist mark is not valid.' USING ERRCODE = 'check_violation';
  END IF;
  SELECT participant_id INTO v_participant FROM public.vs_housing_cases WHERE id = p_case_id;
  IF v_participant IS NULL OR NOT public.vs_can_write_participant(v_participant) THEN
    RAISE EXCEPTION 'Not allowed to update this participant' USING ERRCODE = 'insufficient_privilege';
  END IF;
  INSERT INTO public.vs_housing_checklist_marks (case_id, participant_id, item_key, state)
  VALUES (p_case_id, v_participant, p_item_key, p_state)
  ON CONFLICT (case_id, item_key) DO UPDATE SET state = EXCLUDED.state, updated_at = now(), updated_by = auth.uid();
END $$;

ALTER TABLE public.vs_housing_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vs_housing_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vs_housing_signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vs_housing_checklist_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vs_housing_form_restricted ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vs_housing_form_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vs_ami_fmr_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vs_housing_cases_select ON public.vs_housing_cases;
CREATE POLICY vs_housing_cases_select ON public.vs_housing_cases
  FOR SELECT TO authenticated USING (public.vs_can_see_participant(participant_id));
DROP POLICY IF EXISTS vs_housing_forms_select ON public.vs_housing_forms;
CREATE POLICY vs_housing_forms_select ON public.vs_housing_forms
  FOR SELECT TO authenticated USING (public.vs_can_see_participant(participant_id));
DROP POLICY IF EXISTS vs_housing_signatures_select ON public.vs_housing_signatures;
CREATE POLICY vs_housing_signatures_select ON public.vs_housing_signatures
  FOR SELECT TO authenticated USING (public.vs_can_see_participant(participant_id));
DROP POLICY IF EXISTS vs_housing_marks_select ON public.vs_housing_checklist_marks;
CREATE POLICY vs_housing_marks_select ON public.vs_housing_checklist_marks
  FOR SELECT TO authenticated USING (public.vs_can_see_participant(participant_id));
DROP POLICY IF EXISTS vs_housing_templates_select ON public.vs_housing_form_templates;
CREATE POLICY vs_housing_templates_select ON public.vs_housing_form_templates
  FOR SELECT TO authenticated USING (public.vs_current_access_role() IS NOT NULL);
DROP POLICY IF EXISTS vs_ami_fmr_select ON public.vs_ami_fmr_limits;
CREATE POLICY vs_ami_fmr_select ON public.vs_ami_fmr_limits
  FOR SELECT TO authenticated USING (public.vs_current_access_role() IS NOT NULL);

-- No direct writes and no direct read of restricted answers. Functions above are the door.
REVOKE ALL ON public.vs_housing_cases, public.vs_housing_forms, public.vs_housing_signatures,
  public.vs_housing_checklist_marks, public.vs_housing_form_restricted,
  public.vs_housing_form_templates, public.vs_ami_fmr_limits
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.vs_housing_cases, public.vs_housing_forms, public.vs_housing_signatures,
  public.vs_housing_checklist_marks, public.vs_housing_form_templates, public.vs_ami_fmr_limits
  TO authenticated, service_role;

REVOKE ALL ON FUNCTION
  public.vs_can_see_restricted(uuid),
  public.vs_housing_start_case(uuid, text, text),
  public.vs_housing_save_case(uuid, jsonb),
  public.vs_housing_open_form(uuid, text),
  public.vs_housing_save_draft(uuid, jsonb, jsonb),
  public.vs_housing_read_restricted(uuid),
  public.vs_housing_sign(uuid, text, text, text),
  public.vs_housing_revise(uuid),
  public.vs_housing_set_mark(uuid, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.vs_can_see_restricted(uuid),
  public.vs_housing_start_case(uuid, text, text),
  public.vs_housing_save_case(uuid, jsonb),
  public.vs_housing_open_form(uuid, text),
  public.vs_housing_save_draft(uuid, jsonb, jsonb),
  public.vs_housing_read_restricted(uuid),
  public.vs_housing_sign(uuid, text, text, text),
  public.vs_housing_revise(uuid),
  public.vs_housing_set_mark(uuid, text, text)
  TO authenticated, service_role;
