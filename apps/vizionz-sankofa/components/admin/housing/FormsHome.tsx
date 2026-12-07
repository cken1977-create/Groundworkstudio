'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

function useOptionalRouter() {
  try {
    return useRouter()
  } catch {
    return { push: (_href: string) => undefined, refresh: () => undefined }
  }
}
import { FORMS } from '@/lib/housing-forms/registry'
import { primaryBtn, secondaryBtn, inputStyle } from '@/components/admin/ui'
import { openHousingForm, startHousingCase } from '@/app/admin/actions/housing-forms'
import { ChecklistPanel } from './ChecklistPanel'
import type { ItemMark } from '@/lib/housing-forms/checklist'

export type FormSummary = { id: string; formKey: string; version: number; status: 'draft' | 'signed'; signedAt: string | null }

export function FormsHome({
  participantId,
  participantName,
  suggestedCounty,
  available,
  caseId,
  assistance,
  county,
  startedOn,
  forms,
  formStates,
  marks,
  signedOn,
  canWrite,
  asOf,
}: {
  participantId: string
  participantName: string
  suggestedCounty: 'bernalillo' | 'lea' | 'other'
  available: boolean
  caseId: string | null
  assistance: 'rapid_rehousing' | 'homeless_prevention' | null
  county: string | null
  startedOn: string | null
  forms: FormSummary[]
  formStates: Record<string, 'missing' | 'draft' | 'signed'>
  marks: Record<string, ItemMark>
  signedOn: string[]
  canWrite: boolean
  asOf: string
}) {
  const router = useOptionalRouter()
  const [assistancePick, setAssistance] = useState<'rapid_rehousing' | 'homeless_prevention'>('homeless_prevention')
  const [countyPick, setCounty] = useState<'bernalillo' | 'lea' | 'other'>(suggestedCounty)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const byKey = new Map(forms.map((form) => [form.formKey, form]))

  async function start() {
    setBusy(true)
    const result = await startHousingCase(participantId, assistancePick, countyPick)
    setBusy(false)
    setMessage(result.ok ? 'Housing file started.' : result.error)
    if (result.ok) router.refresh()
  }

  async function open(formKey: string) {
    if (!caseId) return
    setBusy(true)
    const result = await openHousingForm(participantId, caseId, formKey)
    setBusy(false)
    if (!result.ok || !result.id) {
      setMessage(result.ok ? 'Could not open that form.' : result.error)
      return
    }
    router.push(`/admin/participants/${participantId}/forms/${result.id}`)
  }

  if (!available) {
    return (
      <section data-testid="housing-forms-tab">
        <h2 style={{ fontFamily: '"DM Serif Display", Georgia, serif' }}>Housing forms</h2>
        <p>Housing forms are not available until the database update is applied. Nothing on this record was changed.</p>
      </section>
    )
  }

  return (
    <section data-testid="housing-forms-tab">
      <h2 style={{ fontFamily: '"DM Serif Display", Georgia, serif', fontSize: '32px', marginTop: 0 }}>HOME-ARP forms</h2>
      <p style={{ maxWidth: '680px', lineHeight: 1.5 }}>
        Rapid rehousing and homeless prevention for {participantName}. Name, address, household, income, and county fill in from this record and from forms already saved. A signed form locks. Changing it starts a new version.
      </p>
      {message && <p role="status">{message}</p>}
      {!caseId && canWrite && (
        <div style={{ display: 'grid', gap: '12px', maxWidth: '420px', marginBottom: '24px' }}>
          <label>Assistance
            <select style={inputStyle} value={assistancePick} onChange={(event) => setAssistance(event.target.value as typeof assistancePick)}>
              <option value="homeless_prevention">Homeless prevention</option>
              <option value="rapid_rehousing">Rapid rehousing</option>
            </select>
          </label>
          <label>County
            <select style={inputStyle} value={countyPick} onChange={(event) => setCounty(event.target.value as typeof countyPick)}>
              <option value="bernalillo">Bernalillo</option>
              <option value="lea">Lea</option>
              <option value="other">Other</option>
            </select>
          </label>
          <button type="button" style={primaryBtn(busy)} disabled={busy} onClick={start}>Start housing file</button>
        </div>
      )}
      {!caseId && !canWrite && <p>No housing file has been started.</p>}
      {caseId && (
        <>
          <p style={{ fontSize: '14px' }}>
            {assistance === 'rapid_rehousing' ? 'Rapid rehousing' : 'Homeless prevention'}
            {county ? ` · ${county === 'lea' ? 'Lea' : county === 'bernalillo' ? 'Bernalillo' : 'Other'} County` : ''}
            {startedOn ? ` · started ${startedOn}` : ''}
          </p>
          <ChecklistPanel
            participantId={participantId}
            caseId={caseId}
            assistance={assistance}
            startedOn={startedOn}
            signedOn={signedOn}
            forms={formStates}
            marks={marks}
            canWrite={canWrite}
            asOf={asOf}
          />
          <h3>Forms</h3>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {FORMS.map((form) => {
              const row = byKey.get(form.key)
              const label = row ? `${row.status === 'signed' ? 'Signed' : 'Draft'} · version ${row.version}` : 'Not started'
              return (
                <li key={form.key} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '10px 0', borderBottom: '1px solid rgba(10,10,10,0.08)', flexWrap: 'wrap' }}>
                  <span>
                    <strong>{form.title}</strong>
                    <div style={{ fontSize: '13px', color: 'rgba(10,10,10,0.65)' }}>{label}{row?.signedAt ? ` · ${row.signedAt.slice(0, 10)}` : ''}</div>
                  </span>
                  {row ? (
                    <Link href={`/admin/participants/${participantId}/forms/${row.id}`} style={secondaryBtn()}>Open</Link>
                  ) : canWrite ? (
                    <button type="button" style={secondaryBtn(busy)} disabled={busy} onClick={() => open(form.key)}>Start</button>
                  ) : (
                    <span>Not started</span>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
