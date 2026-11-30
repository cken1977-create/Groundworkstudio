-- YAKINI BUILDER · Why a model draft was turned down, and which fields fell back (after the D6 live drafts).
-- Rule names and field paths only, never the copy: [{"rule":"schema","path":"pages.2.sections","attempt":1}].
-- Additive and safe to run on a live database; the app writes runs without these columns until it is applied.

alter table builder.ai_runs
  add column if not exists reject_reasons jsonb not null default '[]'::jsonb,
  add column if not exists copy_fallbacks jsonb not null default '[]'::jsonb;

alter table builder.ai_runs
  add constraint ai_runs_reject_reasons_shape check (jsonb_typeof(reject_reasons) = 'array' and octet_length(reject_reasons::text) <= 16384),
  add constraint ai_runs_copy_fallbacks_shape check (jsonb_typeof(copy_fallbacks) = 'array' and octet_length(copy_fallbacks::text) <= 16384);

comment on column builder.ai_runs.reject_reasons is 'Why model drafts were turned down: rule, field path, attempt. Never copy text.';
comment on column builder.ai_runs.copy_fallbacks is 'Fields changed on the kept draft (kit copy, placeholder, invented proof removed): rule and path. Never copy text.';
