import React from 'react'
import Link from 'next/link'
import type { QueueCounts } from '@/lib/housing-forms/queue'

export function FormsDashboardCard({
  counts,
  available,
  canWrite,
}: {
  counts: QueueCounts
  available: boolean
  canWrite: boolean
}) {
  const description = !available
    ? 'Housing forms open after the database update is applied. Nothing is changed from this card.'
    : `${counts.draftsInProgress} draft${counts.draftsInProgress === 1 ? '' : 's'} in progress · ${counts.awaitingSignature} awaiting signature.`
  return (
    <Link href="/admin/forms" data-testid="forms-dashboard-card" style={{ textDecoration: 'none', color: 'inherit' }}>
      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid rgba(10, 10, 10, 0.08)',
          borderRadius: '2px',
          padding: '24px',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
        }}
      >
        <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#CE1126', marginBottom: '10px', fontFamily: 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace' }}>
          Housing
        </div>
        <h3 style={{ fontSize: '20px', lineHeight: 1.2, fontWeight: 600, color: '#0A0A0A', margin: '0 0 12px', fontFamily: '"DM Serif Display", Georgia, serif' }}>
          Forms
        </h3>
        <p style={{ fontSize: '14px', lineHeight: 1.55, color: 'rgba(10, 10, 10, 0.65)', margin: 0, flex: 1 }}>
          HOME-ARP rapid rehousing and homeless prevention. {description}
          {canWrite ? '' : ' View only.'}
        </p>
        <div style={{ marginTop: '16px', fontSize: '12px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0A2548' }}>
          Open →
        </div>
      </div>
    </Link>
  )
}
