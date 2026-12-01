# Phase 5 — Custom domains (5a) + client-owned hosting hand-off (5b) (spec v1.3, 2026-11-30)

Phase 5 is split: **5a custom domains** and **5b "Move to my accounts"** (client-owned hosting), both below.

## Goal
A paying owner connects their own domain. The studio shows the exact DNS records, checks them,
and once they are right the site is served there with HTTPS and that address becomes the main
one; the `name.yakini.digital` address keeps working and forwards to it.

## Flow (`/sites/[id]/domain`, owners and operators; works without JavaScript)
1. Enter a domain: a whole domain (`example.com`, also adds `www.example.com`) or a subdomain
   (`shop.example.com`). Refused: yakini.digital and its subdomains, vercel.app, IP addresses,
   names that aren't valid host names, a name another site uses. One custom domain per site.
2. Plan gate: an active plan (or an operator) is required.
3. The studio adds the name(s) to the Builder project (Vercel Domains API) and shows the records
   Vercel asks for: `A @ <IP>` for a whole domain, `CNAME <label> <target>` for www and subdomains,
   and a `TXT` record when Vercel needs proof of ownership. Values come from Vercel, never guessed.
4. "Check now" (and the nightly cleanup) asks Vercel again. Status: waiting for DNS → active
   (HTTPS issued by Vercel). When the main name is active it becomes the site's primary address;
   other addresses redirect to it (existing renderer rule).
5. Remove: the names are removed from Vercel, the subdomain becomes primary again. Audited.

## Acceptance
- Test domain `test.brsaregistry.com` (Clarence's; the apex is live elsewhere and must not be
  touched) goes live end to end.
- Browser test at 390/1280 of connect → records → active → remove (test mode stand-in).
- Migration + DB tests for the new functions; no client access to domain writes.

## Phase 5 additions (2026-11-30, Clarence's Phase 5–8 plan)
- **SSL wait.** When the host reports a name verified and pointed, the studio makes one HTTPS
  request to it. Only when it answers with a valid certificate does the name become `active`
  (served, and the main address). Until then the row stays `pending` with `verification.ssl =
  'pending'` ("Turning on the secure lock"). A name already live is never taken down by a failed probe.
- **R12 gate.** Connecting a domain needs a signed agreement (`tenants.agreement_signed_at`), for
  operators too. The plan gate (active plan, or an operator) is unchanged.
- **"Your domain is live"** (`/sites/[id]/domain/live`): what was checked (serves, secure lock,
  main address, www and the free address forward) and a DNS health table: each record the owner
  added, looked up in public DNS now (found / not found yet / couldn't check).
- **Host routing.** Unchanged design: `site_for_host` serves only `active` names and always the
  site's current `published_version_id`; non-primary names 308 to the primary (tests added).

# Phase 5b — "Move to my accounts" (R3, core 13.1 / 13.6)

## Goal
A paying, signed owner can move their site to hosting and a database in their own name, with
Yakini as operator. Yakini hosting stays the default until they choose to leave.

## What the studio does (`/sites/[id]/move`, owners and operators; works without JavaScript)
1. **Before you move** (automatic): agreement signed, plan active, own domain working (recommended).
2. **Owner steps** (ticked by the owner): own hosting account, own database account, Yakini added
   as a member of both. Plan gate: an active plan or an operator.
3. **Yakini steps** (operator only): confirm access to both accounts (only after the owner's three
   steps; unticking an owner step clears it), download the **settings file** (setting names,
   domain records, project references; never a value, key or token; audited as
   `export.create` / `runtime_config`), and **record the move** with the client's hosting and
   database project references (needs R12 + every step). "Move back" (the rollback plan) always works.
4. Every change is audited (`handoff.step`, `runtime.serve`).

## Storage
`site_runtime_links` (one row per site): `served_by` (`yakini` | `client_account`), project
references (plain identifiers only), `handoff_steps`. Owners of the tenant and operators can read;
nobody writes directly (server-only functions). The Phase 0 `runtime_links` table keeps its own
job (the runtime call-back secret, service role only), which is why the name differs.

## Not in Phase 5b
The deploy into the client's accounts (the single-site runtime package and the domain swap) is
an operator job; the ready-to-deploy folder ships with "Download my site" (Phase 6) and the push
path with Phase 8. Nothing in the studio signs in to a client account or copies a secret.
