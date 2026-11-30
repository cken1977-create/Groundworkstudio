-- YAKINI BUILDER · Why a new draft fell back to the kit template.
-- Additive only. Clarence runs this SQL; the Builder never applies migrations to the live database.
--
-- When the writer's answer can't be used, the draft falls back to the kit template. Until now nothing
-- said why. Two columns on ai_runs record it:
--   reject_reason  the stage that ended it (structure, kit_rules, copy_rules, injection, style, ...)
--   reject_rules   short rule codes with JSON paths, e.g. 'too_big@pages.0.sections.1.props.headline'
-- Codes are rule names and paths only. The shape check below makes it impossible to store the
-- writer's or the business's words here (no spaces, quotes or free text). No prompt bodies, as before.
-- ai_runs keeps its existing RLS; nothing new is readable by anyone.

create or replace function builder.reject_rules_ok(p_rules text[]) returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select coalesce(cardinality(p_rules), 0) <= 20
     and coalesce(bool_and(r is not null and r ~ '^[a-z0-9_-]{1,40}(@[A-Za-z0-9_.-]{1,120})?$'), true)
  from unnest(coalesce(p_rules, '{}'::text[])) as r
$$;

alter table builder.ai_runs
  add column if not exists reject_reason text
    check (reject_reason is null or reject_reason in (
      'no_tool_call', 'structure', 'kit_rules', 'copy_rules', 'injection', 'style', 'final_check',
      'timeout', 'error', 'skipped', 'assemble', 'deadline')),
  add column if not exists reject_rules text[] not null default '{}'
    check (builder.reject_rules_ok(reject_rules));

-- A run whose draft was used never carries a reason; rules only come with a reason.
alter table builder.ai_runs drop constraint if exists ai_runs_reject_shape;
alter table builder.ai_runs add constraint ai_runs_reject_shape check (
  (outcome <> 'ok' or reject_reason is null) and (reject_reason is not null or cardinality(reject_rules) = 0)
);
