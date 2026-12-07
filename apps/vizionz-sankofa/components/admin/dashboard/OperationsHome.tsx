import React, { type ReactNode } from 'react'
import Link from 'next/link'
import { formatDateTimeValue } from '@/lib/format/datetime'
import { STALE_INTAKE_DAYS, type CountyCounts, type LiveCount } from '@/lib/dashboard/home'

export type DashLink = { key: string; label: string; href: string }
export type ActivityRow = { id: string; who: string; what: string; occurredAt: string }

export function OperationsHome({
  canEdit,
  activeClients,
  newIntakes,
  drafts,
  awaitingSignature,
  counties,
  draftLinks,
  unsigned,
  missingFile,
  staleIntakes,
  activity,
}: {
  canEdit: boolean
  activeClients: LiveCount
  newIntakes: LiveCount
  drafts: LiveCount
  awaitingSignature: LiveCount
  counties: CountyCounts
  draftLinks: DashLink[]
  unsigned: DashLink[] | 'soon'
  missingFile: DashLink[] | 'soon'
  staleIntakes: DashLink[] | 'soon'
  activity: { kind: 'live'; rows: ActivityRow[] } | { kind: 'soon' }
}) {
  return (
    <div data-testid="operations-home">
      <style>{`
        .ops-metrics { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1px; background: rgba(10,10,10,0.08); border: 1px solid rgba(10,10,10,0.08); margin-bottom: 16px; }
        .ops-split { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 16px; margin-bottom: 16px; }
        .ops-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
        .ops-actions a { min-height: 44px; display: inline-flex; align-items: center; }
        @media (max-width: 900px) {
          .ops-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .ops-split { grid-template-columns: 1fr; }
        }
        @media (max-width: 420px) {
          .ops-metrics { grid-template-columns: 1fr; }
        }
      `}</style>

      <section className="ops-metrics" aria-label="Today">
        <Metric label="Active clients" metric={activeClients} />
        <Metric label="New intakes this week" metric={newIntakes} />
        <Metric label="Forms in draft" metric={drafts} />
        <Metric label="Waiting on signature" metric={awaitingSignature} />
        <CountyMetric counties={counties} />
      </section>

      <nav className="ops-actions" aria-label="Quick actions">
        {canEdit && <Action href="/admin/participants/new">New client intake</Action>}
        <Action href="/admin/intakes">Get Help requests</Action>
        <Action href="/admin/participants">Find client</Action>
        <Action href="/admin/forms">Export PDF</Action>
      </nav>

      <div className="ops-split">
        <Panel kicker="Housing" title="Forms">
          <p style={quiet}>
            {canEdit
              ? 'Open a client to start a form. Drafts below are ready to pick up.'
              : 'View only. Drafts are listed below.'}
          </p>
          {canEdit && <div style={{ display: 'block', margin: '12px 0' }}><Action href="/admin/participants">Start a form</Action></div>}
          <LinkList items={draftLinks} empty="No drafts." />
          <p style={{ margin: '12px 0 0' }}><Link href="/admin/forms" style={linkStyle}>All forms →</Link></p>
        </Panel>

        <Panel kicker="Follow up" title="Needs attention">
          <Group title="Unsigned forms" items={unsigned} empty="No unsigned forms." />
          <Group title="Missing from the client file" items={missingFile} empty="No missing checklist items." />
          <Group title={`Stale intakes · no activity in ${STALE_INTAKE_DAYS} days`} items={staleIntakes} empty="No stale intakes." />
        </Panel>
      </div>

      <Panel kicker="Recorded" title="Recent activity">
        {activity.kind === 'soon' ? <Soon /> : activity.rows.length === 0 ? <p style={quiet}>No activity recorded yet.</p> : (
          <ul style={listStyle}>
            {activity.rows.map((row) => (
              <li key={row.id} style={rowStyle}>
                <strong>{row.who}</strong> {row.what}
                <span style={{ display: 'block', color: 'rgba(10,10,10,0.5)', fontSize: '12px' }}>{formatDateTimeValue(row.occurredAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

function Metric({ label, metric }: { label: string; metric: LiveCount }) {
  return (
    <div style={cellStyle}>
      <div style={kickerStyle}>{label}</div>
      <div style={valueStyle}>{metric.kind === 'soon' ? 'Coming soon' : metric.value}</div>
    </div>
  )
}

function CountyMetric({ counties }: { counties: CountyCounts }) {
  return (
    <div style={cellStyle}>
      <div style={kickerStyle}>Clients by county</div>
      {counties.kind === 'soon' ? <div style={valueStyle}>Coming soon</div> : (
        <div style={{ ...valueStyle, fontSize: '18px', lineHeight: 1.35 }}>
          Bernalillo {counties.bernalillo}
          <span style={{ display: 'block' }}>Lea {counties.lea}</span>
        </div>
      )}
    </div>
  )
}

function Panel({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  return (
    <section style={{ background: '#fff', border: '1px solid rgba(10,10,10,0.08)', borderTop: '3px solid #0A2548', padding: '16px 18px', marginBottom: '16px' }}>
      <div style={kickerStyle}>{kicker}</div>
      <h2 style={{ fontFamily: '"DM Serif Display", Georgia, serif', fontSize: '26px', margin: '4px 0 12px' }}>{title}</h2>
      {children}
    </section>
  )
}

function Group({ title, items, empty }: { title: string; items: DashLink[] | 'soon'; empty: string }) {
  return (
    <div style={{ marginBottom: '14px' }}>
      <h3 style={{ fontSize: '13px', letterSpacing: '0.08em', textTransform: 'uppercase', margin: '0 0 6px' }}>{title}</h3>
      {items === 'soon' ? <Soon /> : <LinkList items={items} empty={empty} />}
    </div>
  )
}

function LinkList({ items, empty }: { items: DashLink[]; empty: string }) {
  if (items.length === 0) return <p style={quiet}>{empty}</p>
  return (
    <ul style={listStyle}>
      {items.map((item) => (
        <li key={item.key} style={rowStyle}>
          <Link href={item.href} style={linkStyle}>{item.label}</Link>
        </li>
      ))}
    </ul>
  )
}

function Action({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} style={{ ...linkStyle, background: '#0A0A0A', color: '#fff', padding: '10px 14px', borderRadius: '4px', marginRight: '8px' }}>
      {children}
    </Link>
  )
}

function Soon() {
  return <p style={{ ...quiet, letterSpacing: '0.06em', textTransform: 'uppercase', fontSize: '12px' }}>Coming soon</p>
}

const cellStyle = { background: '#fff', padding: '14px 16px' }
const kickerStyle = { fontSize: '11px', fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: '#CE1126', fontFamily: 'ui-monospace, Menlo, monospace' }
const valueStyle = { fontFamily: '"DM Serif Display", Georgia, serif', fontSize: '32px', lineHeight: 1.1, marginTop: '6px' }
const quiet = { margin: 0, color: 'rgba(10,10,10,0.65)', fontSize: '14px', lineHeight: 1.5 }
const linkStyle = { color: '#0A2548', fontWeight: 600, textDecoration: 'none' }
const listStyle = { listStyle: 'none', margin: '8px 0 0', padding: 0 }
const rowStyle = { padding: '8px 0', borderTop: '1px solid rgba(10,10,10,0.06)', fontSize: '14px' }
