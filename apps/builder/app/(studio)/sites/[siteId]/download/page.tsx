import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { currentUser } from '@/lib/server/auth'
import { siteMember } from '@/lib/server/publish'
import { getRuntime } from '@/lib/server/runtime'
import { signinPath } from '@/lib/server/signin'
import { EXPORT_RESULTS, exportView, type ExportResultCode } from '@/lib/server/site-export'

/**
 * "Download my site" (Phase 6, R3): the owner makes a zip of their whole site and downloads it.
 * Without a plan: the site file, their own photos and a README with their brand colors. With a
 * plan: also every page as plain files and a ready-to-host website folder. Links work 24 hours.
 * Works without JavaScript.
 */
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Download my site', robots: { index: false, follow: false } }

type Props = { params: Promise<{ siteId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }
const btn = 'inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold'

const when = (d: Date) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Denver', timeZoneName: 'short' }).format(d)
const size = (b: number | null) => (b === null ? '' : b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`)

function Item({ on, label, help }: { on: boolean; label: string; help: string }) {
  return (
    <li className="flex gap-3" data-testid={on ? 'included' : 'not-included'}>
      <span aria-hidden="true" className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${on ? 'border-gold bg-gold text-ink' : 'border-paper/40'}`}>{on ? '✓' : ''}</span>
      <span><span className="font-semibold">{label}</span><span className="sr-only">: {on ? 'included' : 'comes with a plan'}</span><span className="block text-sm text-muted">{help}</span></span>
    </li>
  )
}

export default async function DownloadPage({ params, searchParams }: Props) {
  const { siteId } = await params
  const q = await searchParams
  const result = typeof q.result === 'string' && q.result in EXPORT_RESULTS ? (q.result as ExportResultCode) : null
  let rt
  try { rt = getRuntime() } catch { notFound() }
  const m = await siteMember(rt, siteId)
  if (!m) { if (!(await currentUser())) redirect(signinPath(`/sites/${siteId}/download`)); notFound() }
  const v = await exportView(rt, m)
  const full = v.tier === 'full'

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-5 py-10">
      <a href={`/sites/${siteId}/publish`} className="inline-flex min-h-11 items-center text-paper/85 underline-offset-4 hover:text-gold hover:underline">← Back to Publish</a>
      <h1 className="mt-4 font-serif text-4xl">Download my site</h1>
      <p className="mt-2 text-paper/85">Your site is yours. Download everything in it as one zip file, any time. It opens on a phone or a computer.</p>
      {result ? <p role="status" className="mt-6 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3" data-testid="export-result">{EXPORT_RESULTS[result]}</p> : null}

      <section className="mt-8 rounded-2xl border border-paper/15 p-6" aria-labelledby="inside-h">
        <h2 id="inside-h" className="text-xl font-semibold">What’s in your download</h2>
        <ul className="mt-3 space-y-3">
          <Item on label="Your site file" help="Every word, page, menu item, hour and setting, in one file your site can be rebuilt from." />
          <Item on label="Your photos" help="Photos and a logo you uploaded, with what you may do with each one. Photos from Yakini’s library or made for your site stay with your Yakini site." />
          <Item on label="A README with your brand colors" help="Your colors exactly as stored, and a list of what’s inside." />
          <Item on={full} label="Every page, ready to open" help="Your site as plain web pages that open in any browser, even with no internet." />
          <Item on={full} label="A ready-to-host website folder" help="For a web developer: your site, ready to put on any host. No passwords or keys inside." />
        </ul>
        {!full ? (
          <div className="mt-5 border-t border-paper/15 pt-4">
            <p className="text-paper/85">Ready-to-open pages and the website folder come with every plan.</p>
            {v.manage ? <a href={`/sites/${siteId}/plan`} className={`${btn} mt-3 border border-paper/25 hover:border-gold`}>Choose a plan</a> : null}
          </div>
        ) : null}
      </section>

      <section className="mt-6 rounded-2xl border border-paper/15 p-6" aria-labelledby="make-h">
        <h2 id="make-h" className="text-xl font-semibold">Make a download</h2>
        {!v.manage ? (
          <p className="mt-2">Only the owner can download the site.</p>
        ) : (
          <form method="post" action={`/api/sites/${siteId}/exports`} className="mt-3">
            <p className="text-paper/85">{v.published ? 'Made from your published site.' : 'Made from your current draft. You haven’t published yet.'} Up to 5 a day.</p>
            <button className={`${btn} mt-4 bg-gold text-ink`} data-testid="make-export">Make my download</button>
          </form>
        )}
        {v.rows.length ? (
          <>
            <h3 className="mt-6 font-semibold">Your downloads</h3>
            <ul className="mt-2 divide-y divide-paper/15" data-testid="export-list">
              {v.rows.map((r) => {
                const live = r.linkLive
                const label = r.tier === 'full' ? 'Full download' : 'Site file and photos'
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid="export-row">
                    <span>
                      <span className="font-semibold">{label}</span>
                      <span className="block text-sm text-muted">
                        Made {when(r.createdAt)}{r.bytes ? ` · ${size(r.bytes)}` : ''}
                        {live ? ` · link works until ${when(r.expiresAt!)}` : r.status === 'failed' ? ' · didn’t finish' : r.status === 'building' ? ' · being made' : ' · link expired'}
                      </span>
                    </span>
                    {live ? <a href={`/api/sites/${siteId}/exports/${r.id}`} className={`${btn} min-h-11 border border-paper/25 hover:border-gold`} download aria-label={`Download: ${label}, made ${when(r.createdAt)}`}>Download</a> : null}
                  </li>
                )
              })}
            </ul>
          </>
        ) : null}
      </section>
    </main>
  )
}
