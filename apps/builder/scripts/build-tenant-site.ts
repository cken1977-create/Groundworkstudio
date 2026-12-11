/**
 * Builds a tenant's website folder from its definition (apps/builder/tenants/<slug>/tenant.ts):
 *
 *   npm run tenant:build -w builder -- paradise-chixn            (pre-launch: noindex, no address)
 *   npm run tenant:build -w builder -- paradise-chixn --host example.com --index   (after launch is approved)
 *
 * Writes sites/<slug>/ at the repo root: a ready-to-host Node app with every page rendered ahead of
 * time. Generated files only: it adds and updates files, and removes files from the folders it
 * owns (public/assets, public/_site-assets) that the new build no longer makes. Never touches a host.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { buildTenantFiles } from '@/lib/tenant/build'
import type { TenantDefinition } from '@/lib/tenant/types'

const app = resolve(__dirname, '..')
const repo = resolve(app, '..', '..')

function list(dir: string, base = dir): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? list(p, base) : [relative(base, p)]
  })
}

async function main() {
  const args = process.argv.slice(2)
  const slug = args.find((a) => !a.startsWith('--'))
  if (!slug || !/^[a-z0-9-]{1,40}$/.test(slug)) { console.error('Usage: tenant:build <slug> [--host <host> --index]'); process.exit(2) }
  const hostIdx = args.indexOf('--host')
  const host = hostIdx >= 0 ? args[hostIdx + 1] ?? null : null
  const indexable = args.includes('--index')
  if (indexable && !host) { console.error('--index needs --host <host>: nothing is indexable without a real address.'); process.exit(2) }
  const { tenant } = (await import(`../tenants/${slug}/tenant`)) as { tenant: TenantDefinition }
  const { files, pages, photos } = await buildTenantFiles(tenant, { host, indexable })
  const out = join(repo, 'sites', slug)
  for (const [name, data] of files) {
    const path = join(out, name)
    mkdirSync(dirname(path), { recursive: true })
    const bytes = typeof data === 'string' ? Buffer.from(data) : data
    if (!existsSync(path) || !readFileSync(path).equals(bytes)) writeFileSync(path, bytes)
  }
  for (const owned of ['public/assets', 'public/_site-assets']) {
    for (const f of list(join(out, owned))) if (!files.has(`${owned}/${f}`)) rmSync(join(out, owned, f))
  }
  console.log(`${slug}: ${pages.length} pages, ${photos.length} photos -> ${relative(repo, out)} (${indexable ? `index on ${host}` : 'noindex'})`)
  const placeholders = photos.filter((p) => p.placeholder).length
  if (placeholders) console.log(`${placeholders} photos are placeholders: overwrite apps/builder/tenants/${slug}/photos/<id>.webp to swap in real ones.`)
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
