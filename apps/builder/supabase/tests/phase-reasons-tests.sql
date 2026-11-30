-- YAKINI BUILDER · Generate rejection reasons on ai_runs. FAKE data.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

-- Signed-in users still can't write ai_runs (server only), reasons included.
SET ROLE authenticated;
SELECT bt.login('a0000000-0000-0000-0000-0000000000a1');
DO $$ BEGIN
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason) VALUES ('generate', 'm', 'g', 'fallback', 'structure')$q$), 'signed-in users cannot write run reasons');
END $$;
RESET ROLE;

SET ROLE service_role;
DO $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome) VALUES ('generate', 'm', 'gen-1.2', 'ok') RETURNING id INTO v_id;
  PERFORM bt.ok((SELECT reject_reason IS NULL AND reject_rules = '{}' FROM builder.ai_runs WHERE id = v_id), 'old-style rows need no reason (defaults are empty)');

  INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason, reject_rules)
  VALUES ('generate', 'm', 'gen-1.2', 'fallback', 'structure', array['invalid_union@pages.0.sections.2', 'kit@pages.1.slug', 'no_submit_site'])
  RETURNING id INTO v_id;
  PERFORM bt.ok((SELECT cardinality(reject_rules) FROM builder.ai_runs WHERE id = v_id) = 3, 'a fallback keeps its stage and rule codes');

  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason) VALUES ('generate', 'm', 'g', 'fallback', 'because I said so')$q$), 'only known stages');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason, reject_rules) VALUES ('generate', 'm', 'g', 'fallback', 'copy_rules', array['banned_term@pages.0 found in: "Call Rosa at 555"'])$q$), 'rule codes cannot carry words (no spaces or quotes)');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason, reject_rules) VALUES ('generate', 'm', 'g', 'fallback', 'style', array['Headline'])$q$), 'rule names are lowercase codes');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason, reject_rules) SELECT 'generate', 'm', 'g', 'fallback', 'style', array_agg('cta@pages.' || g) FROM generate_series(1, 21) g$q$), 'at most 20 rule codes');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason) VALUES ('generate', 'm', 'g', 'ok', 'style')$q$), 'a used draft never carries a reason');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_rules) VALUES ('generate', 'm', 'g', 'fallback', array['kit@pages'])$q$), 'rules only come with a reason');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, reject_reason, reject_rules) VALUES ('generate', 'm', 'g', 'fallback', 'style', array[NULL]::text[])$q$), 'no empty rule codes');
  RAISE NOTICE 'ALL REJECT REASON TESTS PASSED';
END $$;
RESET ROLE;
