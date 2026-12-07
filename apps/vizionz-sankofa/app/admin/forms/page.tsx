import Link from 'next/link'
import { requireOperatorOrEmployee, getAccessRole, getOperatorDisplayName, touchLastActive } from '@/lib/supabase/auth'
import { createClient } from '@/lib/supabase/server'
import { canWriteHousing } from '@/lib/housing-forms/access'
import { loadFormQueue } from '@/lib/housing-forms/load'
import { AdminCrumbs } from '@/components/admin/nav/AdminCrumbs'

export const dynamic = 'force-dynamic'

export default async function FormsQueuePage() {
  const user = await requireOperatorOrEmployee()
  void touchLastActive(user.id)
  const role = getAccessRole(user)
  const canWrite = canWriteHousing(role, true)
  const supabase = await createClient()
  const queue = await loadFormQueue(supabase)
  const name = getOperatorDisplayName(user)

  return (
    <div>
      <AdminCrumbs trail={[{ label: 'Forms' }]} fallbackHref="/admin" fallbackLabel="Home" />
      <div style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#5B2C8F', marginBottom: '12px', fontFamily: 'ui-monospace, Menlo, monospace' }}>
        HOME-ARP
      </div>
      <h1 style={{ fontFamily: '"DM Serif Display", Georgia, serif', fontSize: '36px', margin: '0 0 8px' }}>Forms</h1>
      <p style={{ maxWidth: '680px', lineHeight: 1.55 }}>
        {canWrite
          ? `${name}, these are the housing forms you can open. Start a new one from a client's Forms tab.`
          : `${name}, you can read these forms. This account cannot change them.`}
      </p>
      {!queue.available && (
        <p>Housing forms are not available until the database update is applied.</p>
      )}
      {queue.available && (
        <p style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '13px', letterSpacing: '0.04em' }}>
          {queue.counts.draftsInProgress} drafts in progress · {queue.counts.awaitingSignature} awaiting signature
        </p>
      )}
      <ul style={{ listStyle: 'none', padding: 0, margin: '24px 0' }}>
        {queue.rows.map((row) => (
          <li key={row.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', padding: '12px 0', borderBottom: '1px solid rgba(10,10,10,0.08)' }}>
            <span>
              <Link href={`/admin/participants/${row.participantId}/forms/${row.id}`} style={{ color: '#0A2548', fontWeight: 600 }}>{row.title}</Link>
              <div style={{ fontSize: '13px', color: 'rgba(10,10,10,0.65)' }}>
                <Link href={`/admin/participants/${row.participantId}?tab=forms`} style={{ color: 'inherit' }}>{row.participantName}</Link>
                {' · '}
                {row.status === 'signed' ? 'Signed' : row.filled > 0 ? 'Awaiting signature' : 'Draft'}
                {' · version '}{row.version}
              </div>
            </span>
            <Link href={`/admin/participants/${row.participantId}/forms/${row.id}`} style={{ color: '#0A2548', fontWeight: 600 }}>Open</Link>
          </li>
        ))}
      </ul>
      {queue.available && queue.rows.length === 0 && <p>No housing forms yet. Open a client and use the Forms tab.</p>}
    </div>
  )
}
