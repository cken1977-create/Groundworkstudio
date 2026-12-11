# Paradise Chixn

Generated from the food truck kit. See `apps/builder/docs/TENANTS.md`.

- Menu: `menu.ts` (single source of truth).
- Words, sections, brand: `tenant.ts`.
- Photos: `photos/<item-id>.webp`. 26 of 27 are temporary placeholders made by Yakini. To use a real
  photo, overwrite the file with the same name, then run
  `npm run tenant:build -w builder -- paradise-chixn`.
- Output: `sites/paradise-chixn/` (committed; a test keeps it current).

Not set yet (kept empty on purpose): ordering links, truck schedule and location, phone, email,
address, hours, domain. Forms are off.
