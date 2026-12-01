-- YAKINI BUILDER · Destiny's voice spend checks. FAKE data.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

-- Signed-in users and visitors can't read voice spend or log voice runs.
SET ROLE authenticated;
SELECT bt.login('a0000000-0000-0000-0000-0000000000a1');
DO $$ BEGIN
  PERFORM bt.ok(bt.raises($q$SELECT builder.ai_voice_usd_today()$q$), 'signed-in users cannot read voice spend');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, usd) VALUES ('voice', 'x', 'voice-1.0', 'ok', 0)$q$), 'signed-in users cannot log voice runs');
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
  PERFORM bt.ok(bt.raises($q$SELECT builder.ai_voice_usd_today()$q$), 'visitors cannot read voice spend');
END $$;
RESET ROLE;

SET ROLE service_role;
DO $$
DECLARE v_before numeric; v_img numeric;
BEGIN
  v_before := builder.ai_voice_usd_today();
  v_img := builder.ai_image_usd_today();
  INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, usd) VALUES ('voice', 'eleven_flash_v2_5', 'voice-1.0', 'ok', 0.05), ('voice', 'eleven_flash_v2_5', 'voice-1.0', 'error', 0), ('image', 'x', 'd4', 'ok', 0.08), ('helper', 'grok-4', 'h', 'ok', 2);
  INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, usd, created_at) VALUES ('voice', 'x', 'voice-1.0', 'ok', 4, now() - interval '2 days');
  PERFORM bt.ok(builder.ai_voice_usd_today() - v_before = 0.05, 'voice spend today counts voice runs only, today only');
  PERFORM bt.ok(builder.ai_image_usd_today() - v_img = 0.08, 'voice runs never count toward image spend');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome, usd) VALUES ('voice', 'x', 'voice-1.0', 'ok', -1)$q$), 'voice spend can never be negative');
  PERFORM bt.ok(bt.raises($q$INSERT INTO builder.ai_runs (kind, model, prompt_version, outcome) VALUES ('speech', 'x', 'v', 'ok')$q$), 'unknown run kinds are still refused');
  RAISE NOTICE 'ALL VOICE TESTS PASSED';
END $$;
RESET ROLE;
