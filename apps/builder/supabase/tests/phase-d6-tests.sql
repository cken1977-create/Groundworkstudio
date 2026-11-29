-- YAKINI BUILDER · Design D6 checks: review quality results. FAKE data.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

-- Signed-in users still can't read reviews (operator only), so they can't see results either.
SET ROLE authenticated;
SELECT bt.login('a0000000-0000-0000-0000-0000000000a1');
DO $$ BEGIN
  PERFORM bt.ok(bt.raises($q$UPDATE builder.publish_reviews SET quality_status = 'done'$q$) OR (SELECT count(*) FROM builder.publish_reviews) = 0, 'signed-in users cannot touch review results');
END $$;
RESET ROLE;

SET ROLE service_role;
DO $$
DECLARE v_r uuid;
BEGIN
  SELECT id INTO v_r FROM builder.publish_reviews LIMIT 1;
  PERFORM bt.ok((SELECT quality_status FROM builder.publish_reviews WHERE id = v_r) = 'not_run', 'a review starts with no quality run');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.publish_reviews SET quality_status = 'running' WHERE id = %L$q$, v_r)), 'a running check needs its nonce');
  UPDATE builder.publish_reviews SET quality_status = 'running', quality_nonce_hash = repeat('a', 64), quality_requested_at = now() WHERE id = v_r;
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.publish_reviews SET quality_status = 'done' WHERE id = %L$q$, v_r)), 'a finished check drops its nonce');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.publish_reviews SET quality_nonce_hash = 'nothex' WHERE id = %L$q$, v_r)), 'the nonce is stored only as a sha256');
  UPDATE builder.publish_reviews SET quality_status = 'done', quality_nonce_hash = null, quality_finished_at = now(),
    quality_results = '{"lighthouse":{"performance":0.99},"axe":{"violations":[]}}'::jsonb WHERE id = v_r;
  PERFORM bt.ok((SELECT quality_results->'lighthouse'->>'performance' FROM builder.publish_reviews WHERE id = v_r) = '0.99', 'results are kept with the review');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.publish_reviews SET quality_results = '[1,2]'::jsonb WHERE id = %L$q$, v_r)), 'results must be an object');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.publish_reviews SET quality_results = jsonb_build_object('x', repeat('y', 70000)) WHERE id = %L$q$, v_r)), 'results are size-capped');
  PERFORM bt.ok(bt.raises(format($q$UPDATE builder.publish_reviews SET quality_status = 'unknown' WHERE id = %L$q$, v_r)), 'only known statuses');
  RAISE NOTICE 'ALL D6 TESTS PASSED';
END $$;
RESET ROLE;
