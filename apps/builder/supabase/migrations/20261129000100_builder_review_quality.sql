-- YAKINI BUILDER · Design D6: operator-only Lighthouse + axe results, stored with the publish review.
-- Additive only. Clarence runs this SQL; the Builder never applies migrations to the live database.
--
-- An operator starts a run from /ops/reviews. A GitHub Actions job opens the version's preview through a
-- short-lived share link, runs Lighthouse and axe, and posts the results back, signed. The results are kept
-- on the review. publish_reviews stays operator-only (no client policies change).

alter table builder.publish_reviews
  add column if not exists quality_status text not null default 'not_run'
    check (quality_status in ('not_run', 'running', 'done', 'failed')),
  -- sha256 of the one-time nonce the job must send back (the nonce itself is never stored).
  add column if not exists quality_nonce_hash text check (quality_nonce_hash is null or quality_nonce_hash ~ '^[0-9a-f]{64}$'),
  add column if not exists quality_share_link_id uuid references builder.share_links(id) on delete set null,
  add column if not exists quality_requested_by uuid references auth.users(id) on delete set null,
  add column if not exists quality_requested_at timestamptz,
  add column if not exists quality_finished_at timestamptz,
  add column if not exists quality_results jsonb
    check (quality_results is null or (jsonb_typeof(quality_results) = 'object' and pg_column_size(quality_results) <= 65536));

-- A run in progress always has its nonce; a finished one never keeps it.
alter table builder.publish_reviews drop constraint if exists publish_reviews_quality_nonce;
alter table builder.publish_reviews add constraint publish_reviews_quality_nonce check (
  (quality_status = 'running') = (quality_nonce_hash is not null)
);
