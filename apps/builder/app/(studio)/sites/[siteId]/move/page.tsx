import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { currentUser } from '@/lib/server/auth'
import { HANDOFF_RESULTS, handoffView } from '@/lib/server/handoff'
import type { HandoffStep } from '@/lib/server/handoff-store'
import { siteMember } from '@/lib/server/publish'
import { getRuntime } from '@/lib/server/runtime'
import { signinPath } from '@/lib/server/signin'

/**
 * "Move to my accounts" (Phase 5b, R3): the hand-off checklist. The owner ticks their steps;
 * Yakini confirms access, downloads the settings file (names only) and records the client's
 * project once the site runs there. Works without JavaScript.
 */
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Move to my own accounts', robots: { index: false, follow: false } }

type Props = { params: Promise<{ siteId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }
const btn = 'inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold'
const OWNER_STEP_COPY: { step: HandoffStep; label: string; help: string }[] = [
  { step: 'hosting_account', label: 'I have my own hosting account', help: 'Yakini sends you the sign-up link. The account is in your name and you keep the password.' },
  { step: 'database_account', label: 'I have my own database account', help: 'Where your form messages and visit counts are kept. Also in your name; Yakini sends the link.' },
  { step: 'added_yakini', label: 'I added Yakini as a member of both accounts', help: 'So Yakini can set things up and keep your site running. Never share your password with anyone, Yakini included.' },
]

function Mark({ done }: { done: boolean }) {
  return <span aria-hidden="true" className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${done ? 'border-gold bg-gold text-ink' : 'border-paper/40'}`}>{done ? '✓' : ''}</span>
}

export default async function MovePage({ params, searchParams }: Props) {
  const { siteId } = await params
  const q = await searchParams
  const result = typeof q.result === 'string' ? q.result : undefined
  let rt
  try { rt = getRuntime() } catch { notFound() }
  const m = await siteMember(rt, siteId)
  if (!m) { if (!(await currentUser())) redirect(signinPath(`/sites/${siteId}/move`)); notFound() }
  const v = await handoffView(rt, m)
  const moved = v.link.servedBy === 'client_account'
  const gated = !v.plan && !v.operator
  const ownerDone = OWNER_STEP_COPY.every((s) => v.link.steps[s.step])
  const auto = [
    { label: 'Your Yakini agreement is signed', done: v.agreement, help: v.agreement ? null : 'Yakini sends it to you to sign.' },
    { label: 'Your plan is active', done: v.plan, help: v.plan ? null : 'Moving comes with every plan.' },
    { label: 'Your own domain works (recommended)', done: v.domainLive, help: v.domainLive ? null : 'Connect it first so it can move with your site.' },
  ]
  const result$ = result && result in HANDOFF_RESULTS ? HANDOFF_RESULTS[result as keyof typeof HANDOFF_RESULTS] : null

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-5 py-10">
      <a href={`/sites/${siteId}/publish`} className="inline-flex min-h-11 items-center text-paper/85 underline-offset-4 hover:text-gold hover:underline">← Back to Publish</a>
      <h1 className="mt-4 font-serif text-4xl">Move to my own accounts</h1>
      <p className="mt-2 text-paper/85">Your site can run on hosting and a database in your own name, with Yakini as your manager. You own it fully. Until you move, Yakini hosts it for you, and nothing changes for your visitors.</p>
      {result$ ? <p role="status" className="mt-6 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3">{result$}</p> : null}

      {moved ? (
        <section className="mt-8 rounded-2xl border border-gold/40 p-6" data-testid="moved">
          <h2 className="text-xl font-semibold">Your site runs on your own accounts</h2>
          <p className="mt-2 text-paper/85">Yakini still manages it for you. Publishing works the same as before.</p>
        </section>
      ) : null}

      <section className="mt-8 rounded-2xl border border-paper/15 p-6" aria-labelledby="ready-h">
        <h2 id="ready-h" className="text-xl font-semibold">Before you move</h2>
        <ul className="mt-3 space-y-3">
          {auto.map((a) => (
            <li key={a.label} className="flex gap-3" data-testid="auto-step"><Mark done={a.done} /><span><span className="font-semibold">{a.label}</span><span className="sr-only">: {a.done ? 'done' : 'not yet'}</span>{a.help ? <span className="block text-sm text-muted">{a.help}</span> : null}</span></li>
          ))}
        </ul>
      </section>

      <section className="mt-6 rounded-2xl border border-paper/15 p-6" aria-labelledby="owner-h">
        <h2 id="owner-h" className="text-xl font-semibold">Your steps</h2>
        {!v.manage ? <p className="mt-2">Only the owner can do these steps.</p> : gated ? (
          <>
            <p className="mt-2 text-paper/85">Choose a plan first. Moving to your own accounts comes with every plan.</p>
            <a href={`/sites/${siteId}/plan`} className={`${btn} mt-4 bg-gold text-ink`}>Choose a plan</a>
          </>
        ) : (
          <ul className="mt-3 space-y-4">
            {OWNER_STEP_COPY.map((s) => {
              const done = Boolean(v.link.steps[s.step])
              return (
                <li key={s.step} className="flex gap-3" data-testid="owner-step">
                  <Mark done={done} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{s.label}<span className="sr-only">: {done ? 'done' : 'not yet'}</span></p>
                    <p className="text-sm text-muted">{s.help}</p>
                    {!moved ? (
                      <form method="post" action={`/api/sites/${siteId}/move`} className="mt-2">
                        <input type="hidden" name="action" value="step" />
                        <input type="hidden" name="step" value={s.step} />
                        <input type="hidden" name="done" value={done ? '0' : '1'} />
                        <button className={`${btn} min-h-11 border border-paper/25 text-sm hover:border-gold`} aria-label={done ? `Undo: ${s.label}` : `Done: ${s.label}`}>{done ? 'Undo' : 'Mark done'}</button>
                      </form>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-paper/15 p-6" aria-labelledby="yakini-h">
        <h2 id="yakini-h" className="text-xl font-semibold">Yakini’s steps</h2>
        <ul className="mt-3 space-y-3">
          <li className="flex gap-3" data-testid="yakini-step"><Mark done={Boolean(v.link.steps.access_confirmed)} /><span><span className="font-semibold">Yakini checked it can reach both accounts</span><span className="sr-only">: {v.link.steps.access_confirmed ? 'done' : 'not yet'}</span></span></li>
          <li className="flex gap-3" data-testid="yakini-step"><Mark done={moved} /><span><span className="font-semibold">Yakini set up your site there and moved your domain</span><span className="block text-sm text-muted">At a time you agree on. If anything looks wrong, Yakini moves it straight back.</span></span></li>
        </ul>

        {v.operator ? (
          <div className="mt-6 border-t border-paper/15 pt-5" data-testid="operator-tools">
            <h3 className="font-semibold">Operator</h3>
            {!moved ? (
              <form method="post" action={`/api/sites/${siteId}/move`} className="mt-3">
                <input type="hidden" name="action" value="step" />
                <input type="hidden" name="step" value="access_confirmed" />
                <input type="hidden" name="done" value={v.link.steps.access_confirmed ? '0' : '1'} />
                <button className={`${btn} border border-paper/25 hover:border-gold`} disabled={!ownerDone && !v.link.steps.access_confirmed}>{v.link.steps.access_confirmed ? 'Undo access check' : 'Confirm access to both accounts'}</button>
              </form>
            ) : null}
            <form method="post" action={`/api/sites/${siteId}/move/config`} className="mt-3">
              <button className={`${btn} border border-paper/25 hover:border-gold`}>Download settings file (names only)</button>
              <p className="mt-1 text-sm text-muted">Setting names, domain records and project references. Never values or keys.</p>
            </form>
            {!moved ? (
              <form method="post" action={`/api/sites/${siteId}/move`} className="mt-5 space-y-3">
                <input type="hidden" name="action" value="serve" />
                <input type="hidden" name="served_by" value="client_account" />
                <p className="font-semibold">Record the client’s projects (after the site runs there)</p>
                {[
                  { name: 'team', label: 'Hosting team reference (optional)' },
                  { name: 'project', label: 'Hosting project reference' },
                  { name: 'database', label: 'Database project reference' },
                ].map((f) => (
                  <label key={f.name} className="block">
                    <span className="block text-sm font-semibold">{f.label}</span>
                    <input name={f.name} maxLength={100} autoComplete="off" spellCheck={false} pattern="[A-Za-z0-9_.\-]{1,100}" required={f.name !== 'team'}
                      className="mt-1 block min-h-11 w-full rounded-xl border border-paper/25 bg-transparent px-3" />
                  </label>
                ))}
                <button className={`${btn} bg-gold text-ink`}>Record the move</button>
              </form>
            ) : (
              <form method="post" action={`/api/sites/${siteId}/move`} className="mt-5">
                <input type="hidden" name="action" value="serve" />
                <input type="hidden" name="served_by" value="yakini" />
                <p className="text-sm text-paper/85" data-testid="serving-refs">Serving project: <code>{v.link.hostingProjectRef}</code> · database: <code>{v.link.databaseProjectRef}</code>{v.link.hostingTeamRef ? <> · team: <code>{v.link.hostingTeamRef}</code></> : null}</p>
                <button className={`${btn} mt-3 border border-paper/25 hover:border-gold`}>Record a move back to Yakini hosting</button>
              </form>
            )}
          </div>
        ) : null}
      </section>
    </main>
  )
}
