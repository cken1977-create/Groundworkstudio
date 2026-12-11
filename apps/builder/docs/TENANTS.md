# Tenants: a business site generated from a Yakini kit

A tenant is one business whose site is generated from a kit (for example the food truck kit) and then
served as plain files by its own static host. Use it when a customer's site should live on its own
project and address instead of in the studio.

## How it works

1. `apps/builder/tenants/<slug>/tenant.ts` exports `tenant: TenantDefinition` (see `lib/tenant/types.ts`).
   It starts from the kit's template (`BUILDER_KITS[kit].template(...)`), changes sections by id (words,
   menu, photos, brand colors), and returns a site file. The kit owns the pages, sections, look and
   layout; the tenant owns only what is the business's own.
2. `apps/builder/tenants/<slug>/photos/` holds the photos. One file per photo, named by id
   (`mojo.webp`). **To swap a placeholder for a real photo, overwrite the file with the same name and
   rebuild.** No code change.
3. `npm run tenant:build -w builder -- <slug>` validates the site file, renders every page with the
   published-page renderer (`renderStatic`) and writes `sites/<slug>/`: a standard Node app
   (`npm install`, `npm run build`, `npm start`) with every page prerendered, the stylesheet, fonts and
   photos. It needs no settings, keys or database.
4. Before launch the build is `noindex` everywhere (meta tag, `X-Robots-Tag`, `robots.txt`, no
   canonical or og:url). After the owner approves an address:
   `npm run tenant:build -w builder -- <slug> --host example.com --index`.
5. A test (`tests/unit/<slug>.test.ts`) fails when the committed `sites/<slug>/` is not what the tenant
   builds today.

Forms stay off (and hidden) until there is a real inbox; placeholders, ordering links, schedule,
address, hours, phone and email stay empty until the owner confirms them.

## Hosting

Point a static host at `sites/<slug>` (root directory). Do not deploy production or attach a domain
without the owner's go-ahead.

## Menu fields every food truck and restaurant gets

The menu section accepts, all optional (older menus are unchanged):

- Dish: `prices` (2 to 4 sizes, each `{ label, price }`; not together with `price`), `availability`
  (a short label such as "Weekends"), `comingSoon` (shows "Coming soon" and no price).
- Category: `note` (a line under the section name) and `choices` (up to 6 groups; each has a `label`,
  `pick` of `one` or `any`, `options`, and for pick-one an optional `default` that must be one of the
  options).

They render in every menu variant, appear in the editor, and are in the AI kit rules.

## Paradise Chixn

`tenants/paradise-chixn/` (menu in `menu.ts`, one source of truth). Built on the food truck kit with
the Signature look (dark surface, full motion).
