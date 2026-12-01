# Phase 6 — Client export + "Download my site" (2026-11-30, Clarence's Phase 5–8 plan)

## Goal
Make "the client owns their system" (R3) real: an owner can download their whole site at any
time, as one zip that opens on a phone or a computer.

## Where
`/sites/[id]/download` ("Download my site"), linked from Publish (the site's settings hub). Owners
and operators only; editors see "Only the owner can download the site." Works without JavaScript.

## What is in the zip (`lib/export/bundle.ts`)
| | No plan (any owner) | Plan (active, or set by an operator) / operator |
|---|---|---|
| `README.txt`: what's inside, brand colors exactly as stored, font style, photos left out | ✓ | ✓ |
| `content/site.json`: the site file (SiteDoc JSON, published version, or the draft if never published) | ✓ | ✓ |
| `content/photos.json` + `photos/`: the photos the owner may take with them, with licence notes | ✓ | ✓ |
| `pages/*.html`: every page as plain files (relative links, own stylesheet and fonts, no scripts) | | ✓ |
| `website/`: ready-to-host folder (pre-rendered pages + site file + photos + fonts, tiny app, no settings) | | ✓ |

- **Photos:** only assets marked `redistributable` (today: the owner's own uploads, and a logo the
  owner uploaded). Library photos, photos made for the site, and photos taken from the business's
  website stay out; `photos.json` lists them by id with a plain reason. Licence notes never include
  a provider, model or prompt.
- **Never in the zip:** passwords, keys, tokens or setting values (R11: the website folder needs no
  settings at all), chat, form messages, visit data, the "Site by Yakini" and Report links.
- **Copy rules:** everything written for the owner passes `lintCopy` (R7, R8); brand colors are
  read, never changed (R6).
- Forms are switched off in the copies (they keep working on the live site).

## Links and limits
- A download is made on the spot (sites are small), stored in the private `site-exports` bucket at
  `<tenant>/<export>.zip`, and is **ready for 24 hours**. Each Download click is audited and gets a
  freshly signed link that ends no later than those 24 hours. The link itself is never stored.
- 5 downloads per site per day. Paused sites can't make one.
- Audit: `export.create` (kind `site`, tier) per download made; `export.download` per click.

## Database (`20261203000100_builder_phase6_exports.sql`, repo only)
Extends the Phase 0 `exports` table (tier, counts, ready time, download count; `app` include) and
adds server-only functions: `start_site_export` (plan gate, daily limit, audit), `finish_site_export`
(24-hour expiry, path check), `fail_site_export`, `record_export_download` (expiry, audit, count),
`expire_site_exports` (marks old rows; never deletes). RLS unchanged: owners and operators read
their tenant's rows; nobody writes directly. Tests: `supabase/tests/phase6-tests.sql`.

## Acceptance
- Browser test at 390 and 1280 (`tests/e2e/export.spec.ts`): paying owner downloads, unzips, and
  the home page and another page open from disk with styles and their own photo; an owner with no
  plan gets the site file and photos only. Screenshots: `phase6-*-{phone-390,desktop-1280}.png`.
- Unit tests (`tests/unit/site-export.test.ts`): zip contents per tier, redistributable-only
  photos, no secrets (canary values), copy lint, plan gate, editors/strangers refused, 24-hour
  expiry, daily limit, audit entries, the Download page.
