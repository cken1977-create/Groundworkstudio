import 'server-only'
import { Resolver } from 'node:dns/promises'
import { apexOf } from '@/lib/domain/parse'
import type { CustomDomainRow, DnsRecord } from './domain-store'
import type { Runtime } from './runtime'
import { fakeDomains } from './vercel-domains'

/**
 * Phase 5 DNS health check: for each record the owner was asked to add, look it up in public DNS
 * and say whether it is there. Read-only DNS queries for names already stored for the site; no
 * request is made to the owner's domain here. Values are compared, never shown beyond what the
 * domain page already shows.
 */
export type RecordHealth = { name: string; record: DnsRecord; found: boolean | null }
export type DomainHealth = { name: string; records: RecordHealth[]; ok: boolean }

const norm = (v: string) => v.trim().toLowerCase().replace(/\.$/, '')

/** The full DNS name a record lives at ("@" is the domain itself). */
export function fqdnFor(name: string, rec: DnsRecord): string {
  const apex = apexOf(name)
  if (rec.host === '@') return apex
  if (rec.host.endsWith(`.${apex}`) || rec.host === apex) return rec.host
  return `${rec.host}.${apex}`
}

type Lookup = (type: DnsRecord['type'], fqdn: string) => Promise<string[] | null>

function realLookup(): Lookup {
  const r = new Resolver({ timeout: 3000, tries: 2 })
  return async (type, fqdn) => {
    try {
      if (type === 'A') return await r.resolve4(fqdn)
      if (type === 'CNAME') return await r.resolveCname(fqdn)
      return (await r.resolveTxt(fqdn)).map((parts) => parts.join(''))
    } catch (e) {
      // "No such record" is an answer (not there); anything else is "couldn't check".
      const code = (e as { code?: string }).code
      return code === 'ENODATA' || code === 'ENOTFOUND' ? [] : null
    }
  }
}

/** Test mode: DNS is whatever the stand-in host says (pointed → A/CNAME there; verified → TXT there). */
function testLookup(rows: CustomDomainRow[]): Lookup {
  const all = fakeDomains()
  return async (type, fqdn) => {
    const row = rows.find((r) => (r.check?.records ?? []).some((rec) => rec.type === type && fqdnFor(r.hostname, rec) === fqdn))
    if (!row) return []
    const d = all.get(row.hostname)
    if (!d) return []
    const recs = (row.check?.records ?? []).filter((rec) => rec.type === type && fqdnFor(row.hostname, rec) === fqdn)
    const there = type === 'TXT' ? d.verified : d.pointed
    return there ? recs.map((x) => x.value) : []
  }
}

export async function dnsHealth(rt: Runtime, rows: CustomDomainRow[], lookup: Lookup = rt.testMode ? testLookup(rows) : realLookup()): Promise<DomainHealth[]> {
  return Promise.all(rows.map(async (row) => {
    const records = await Promise.all((row.check?.records ?? []).map(async (record): Promise<RecordHealth> => {
      const got = await lookup(record.type, fqdnFor(row.hostname, record))
      return { name: row.hostname, record, found: got === null ? null : got.map(norm).includes(norm(record.value)) }
    }))
    return { name: row.hostname, records, ok: records.every((x) => x.found === true) }
  }))
}
