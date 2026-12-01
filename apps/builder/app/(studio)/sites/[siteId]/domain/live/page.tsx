import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { currentUser } from '@/lib/server/auth'
import { dnsHealth } from '@/lib/server/dns-health'
import { canPublish, siteMember } from '@/lib/server/publish'
import { getRuntime } from '@/lib/server/runtime'
import { phase3Settings } from '@/lib/server/settings'
import { signinPath } from '@/lib/server/signin'

/**
 * "Your domain is live" (Phase 5): the confirmation page once the site's own domain works, with a
 * DNS health check of every record the owner added. Owners and operators; works without JavaScript.
 */
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Your domain is live', robots: { index: false, follow: false } }

type Props = { params: Promise<{ siteId: string }> }
const btn = 'inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold'
const FOUND = { true: 'Found', false: 'Not found yet', null: 'Couldn’t check just now' } as const

export default async function DomainLivePage({ params }: Props) {
  const { siteId } = await params
  let rt
  try { rt = getRuntime() } catch { notFound() }
  const m = await siteMember(rt, siteId)
  if (!m) { if (!(await currentUser())) redirect(signinPath(`/sites/${siteId}/domain/live`)); notFound() }
  if (!canPublish(m.role)) notFound()
  const rows = await rt.store.customDomains(siteId)
  const main = rows[0]
  if (!main || main.status !== 'active') redirect(`/sites/${siteId}/domain`)
  const health = await dnsHealth(rt, rows)
  const free = m.info.slug && !m.info.slug.startsWith('draft-') ? `${m.info.slug}.${phase3Settings().rootDomain}` : null
  const others = rows.slice(1)
  const checks: { label: string; ok: boolean | null; testId: string }[] = [
    { label: `${main.hostname} opens your site`, ok: true, testId: 'check-serves' },
    { label: 'The secure lock (HTTPS) is on', ok: main.check?.ssl !== 'pending', testId: 'check-ssl' },
    { label: `${main.hostname} is your site’s main address`, ok: main.isPrimary, testId: 'check-main' },
    ...others.map((o) => ({ label: `${o.hostname} sends visitors to ${main.hostname}`, ok: o.status === 'active' ? true : null, testId: 'check-other' })),
    ...(free ? [{ label: `Your free address ${free} sends visitors to ${main.hostname}`, ok: main.isPrimary, testId: 'check-free' }] : []),
  ]
  const records = health.flatMap((h) => h.records)

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-5 py-10">
      <a href={`/sites/${siteId}/domain`} className="inline-flex min-h-11 items-center text-paper/85 underline-offset-4 hover:text-gold hover:underline">← Back to Your own domain</a>
      <h1 className="mt-4 font-serif text-4xl">Your domain is live</h1>
      <p className="mt-2 text-paper/85">Visitors can now find your site at <a href={`https://${main.hostname}`} className="text-gold underline underline-offset-4 [overflow-wrap:anywhere]">https://{main.hostname}</a>.</p>

      <section className="mt-8 rounded-2xl border border-paper/15 p-6" aria-labelledby="ok-h">
        <h2 id="ok-h" className="text-xl font-semibold">What we checked</h2>
        <ul className="mt-3 space-y-2">
          {checks.map((c) => (
            <li key={c.label} data-testid={c.testId} className="flex items-start gap-3 [overflow-wrap:anywhere]">
              <span aria-hidden="true" className={c.ok ? 'text-gold' : 'text-paper/70'}>{c.ok ? '✓' : c.ok === null ? '…' : '✗'}</span>
              <span>{c.label}<span className="sr-only">: {c.ok ? 'yes' : c.ok === null ? 'still waiting' : 'not yet'}</span></span>
            </li>
          ))}
        </ul>
      </section>

      {records.length ? (
        <section className="mt-6 rounded-2xl border border-paper/15 p-6" aria-labelledby="dns-h">
          <h2 id="dns-h" className="text-xl font-semibold">DNS health</h2>
          <p className="mt-1 text-paper/85">The records you added, as the internet sees them right now. Keep them as they are.</p>
          <ul className="mt-4 divide-y divide-paper/10 border-y border-paper/10" data-testid="dns-health">
            {records.map((r) => (
              <li key={`${r.name}${r.record.type}${r.record.host}${r.record.value}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  <p className="[overflow-wrap:anywhere]"><span className="font-semibold">{r.record.type}</span> record for {r.name}</p>
                  <p className="mt-0.5 text-sm text-paper/85"><code className="break-all">{r.record.value}</code></p>
                </div>
                <p className={`shrink-0 font-semibold ${r.found ? 'text-gold' : 'text-paper/85'}`}>{FOUND[String(r.found) as keyof typeof FOUND]}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">If a record ever shows “Not found yet”, check it where you bought your domain. Changes can take a few minutes, sometimes up to a day.</p>
        </section>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-3">
        <a href={`https://${main.hostname}`} className={`${btn} bg-gold text-ink`}>Open your site</a>
        <a href={`/sites/${siteId}/domain/live`} className={`${btn} border border-paper/25 hover:border-gold`}>Check again</a>
      </div>
    </main>
  )
}
