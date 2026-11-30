-- YAKINI BUILDER · ai_runs reasons (after the D6 live drafts). FAKE data.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

SET ROLE service_role;
DO $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome) VALUES ('generate', 'fake', 'gen-1.2', 'ok') RETURNING id INTO v_id;
  PERFORM bt.ok((SELECT reject_reasons = '[]'::jsonb AND copy_fallbacks = '[]'::jsonb FROM builder.ai_runs WHERE id = v_id), 'a run without reasons stores empty lists');
  INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reasons, copy_fallbacks)
    VALUES ('generate', 'fake', 'gen-1.2', 'fallback', '[{"rule":"schema","path":"pages.2.sections","attempt":1}]', '[]') RETURNING id INTO v_id;
  PERFORM bt.ok((SELECT reject_reasons->0->>'rule' FROM builder.ai_runs WHERE id = v_id) = 'schema', 'reasons are kept with the run');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reasons) VALUES ('generate','fake','x','ok','{"rule":"x"}')$q$), 'reasons must be a list');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, copy_fallbacks) VALUES ('generate','fake','x','ok', jsonb_build_array(repeat('y', 20000)))$q$), 'reasons are size-capped');
  RAISE NOTICE 'ALL AI RUN REASON TESTS PASSED';
END $$;
RESET ROLE;

