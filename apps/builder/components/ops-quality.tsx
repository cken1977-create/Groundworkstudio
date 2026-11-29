import { smallBtn } from '@/components/ops'
import type { ReviewQuality } from '@/lib/server/publish-store'
import { QualityResults } from '@/lib/server/quality-run'

const pct = (n: number | null) => (n === null ? '–' : String(Math.round(n * 100)))

/** D6: Lighthouse + axe on this version's preview (operators only; never blocks a decision). */
export function Quality({ reviewId, q, enabled }: { reviewId: string; q: ReviewQuality; enabled: boolean }) {
  const parsed = q.status === 'done' ? QualityResults.safeParse(q.results) : null
  const r = parsed?.success ? parsed.data : null
  return (
    <section className="mt-4 rounded-xl border border-paper/10 p-4" data-testid="quality" data-quality-status={q.status} aria-label="Lighthouse and axe">
      <h3 className="text-sm font-semibold">Lighthouse and axe (phone)</h3>
      {r ? (
        <>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4" data-testid="quality-scores">
            <div><dt className="text-paper/70">Performance</dt><dd>{pct(r.lighthouse.performance)}</dd></div>
            <div><dt className="text-paper/70">Accessibility</dt><dd>{pct(r.lighthouse.accessibility)}</dd></div>
            <div><dt className="text-paper/70">Best practices</dt><dd>{pct(r.lighthouse.bestPractices)}</dd></div>
            <div><dt className="text-paper/70">SEO</dt><dd>{pct(r.lighthouse.seo)}</dd></div>
            <div><dt className="text-paper/70">Largest paint</dt><dd>{r.lighthouse.lcpMs === null ? '–' : `${(r.lighthouse.lcpMs / 1000).toFixed(2)} s`}</dd></div>
            <div><dt className="text-paper/70">Layout shift</dt><dd>{r.lighthouse.cls === null ? '–' : r.lighthouse.cls.toFixed(3)}</dd></div>
          </dl>
          <p className="mt-2 text-sm" data-testid="quality-axe">{r.axe.violations.length === 0 ? 'axe: no problems found.' : `axe: ${r.axe.violations.length} kind${r.axe.violations.length === 1 ? '' : 's'} of problem.`}</p>
          {r.axe.violations.length ? (
            <ul className="mt-1 list-disc pl-5 text-sm text-paper/85">
              {r.axe.violations.slice(0, 10).map((v) => <li key={v.id}><span className="font-semibold">{v.impact ?? 'unknown'}</span> {v.help} ({v.nodes} place{v.nodes === 1 ? '' : 's'})</li>)}
            </ul>
          ) : null}
          <p className="mt-1 text-xs text-paper/60">Ran {q.finishedAt?.toISOString().slice(0, 16).replace('T', ' ')} UTC on the preview of this version.</p>
        </>
      ) : q.status === 'running' ? <p className="mt-2 text-sm">Running… started {q.requestedAt?.toISOString().slice(11, 16)} UTC.</p>
        : q.status === 'failed' ? <p className="mt-2 text-sm">The last run didn’t finish.</p>
        : <p className="mt-2 text-sm">Not run.</p>}
      {enabled ? (
        q.status !== 'running' ? (
          <form method="post" action={`/api/ops/reviews/${reviewId}/quality`} className="mt-3">
            <button className={smallBtn}>{q.status === 'not_run' ? 'Run Lighthouse and axe' : 'Run again'}</button>
          </form>
        ) : null
      ) : <p className="mt-2 text-xs text-paper/60">Switched off until its two settings are added. It never blocks a decision.</p>}
    </section>
  )
}
