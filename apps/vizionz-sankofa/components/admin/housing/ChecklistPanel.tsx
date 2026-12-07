'use client'

import React, { useState } from 'react'
import { checklistView, recertFlag, type ItemMark, type ItemView } from '@/lib/housing-forms/checklist'
import { setChecklistMark } from '@/app/admin/actions/housing-forms'

const STATE_LABEL: Record<ItemView, string> = {
  missing: 'Missing',
  draft: 'Draft',
  done: 'Done',
  na: 'N/A',
  optional: 'If needed',
  due: 'Due',
  overdue: 'Overdue',
}

export function ChecklistPanel({
  participantId,
  caseId,
  assistance,
  startedOn,
  signedOn,
  forms,
  marks,
  canWrite,
  asOf,
}: {
  participantId: string
  caseId: string
  assistance: 'rapid_rehousing' | 'homeless_prevention' | null
  startedOn: string | null
  signedOn: string[]
  forms: Record<string, 'missing' | 'draft' | 'signed'>
  marks: Record<string, ItemMark>
  canWrite: boolean
  asOf: string
}) {
  const [localMarks, setLocalMarks] = useState(marks)
  const [message, setMessage] = useState<string | null>(null)
  const flag = recertFlag({ assistance, startedOn, signedOn, asOf })
  const rows = checklistView({ marks: localMarks, forms, recert: flag })
  const done = rows.filter((row) => row.state === 'done' || row.state === 'na').length

  async function mark(itemKey: string, state: ItemMark) {
    setLocalMarks((current) => ({ ...current, [itemKey]: state }))
    const result = await setChecklistMark(participantId, caseId, itemKey, state)
    if (!result.ok) {
      setLocalMarks(marks)
      setMessage(result.error)
    }
  }

  return (
    <section data-testid="housing-checklist" style={{ marginBottom: '28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', alignItems: 'baseline' }}>
        <h2 style={{ fontFamily: '"DM Serif Display", Georgia, serif', fontSize: '28px', margin: '0 0 8px' }}>Client file checklist</h2>
        <div style={{ fontFamily: 'ui-monospace, monospace', fontSize: '12px', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{done} of {rows.length} settled</div>
      </div>
      <p role="status" style={{
        margin: '0 0 16px',
        padding: '12px 14px',
        background: flag.state === 'overdue' ? '#FDECEC' : flag.state === 'due' ? '#FFF6E8' : '#F7F4EF',
        borderLeft: `4px solid ${flag.state === 'overdue' ? '#CE1126' : flag.state === 'due' ? '#8A5A00' : '#007A33'}`,
        fontSize: '14px',
        lineHeight: 1.5,
      }}>
        {flag.label}
      </p>
      {message && <p role="status">{message}</p>}
      {sections(rows).map(([section, items]) => (
        <div key={section} style={{ marginBottom: '18px' }}>
          <h3 style={{ fontSize: '13px', letterSpacing: '0.12em', textTransform: 'uppercase', margin: '0 0 8px' }}>{section}</h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {items.map(({ item, state }) => (
              <li key={item.key} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '12px', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid rgba(10,10,10,0.08)' }}>
                <span>
                  {item.label}
                  {item.phase2 ? ' — paper until that form is added' : ''}
                </span>
                <span style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <strong style={{ color: state === 'overdue' || state === 'missing' ? '#CE1126' : state === 'done' ? '#007A33' : '#0A0A0A', fontSize: '13px' }}>{STATE_LABEL[state]}</strong>
                  {canWrite && !item.formKey && (
                    <select aria-label={`Mark ${item.label}`} value={localMarks[item.key] ?? 'missing'} onChange={(event) => mark(item.key, event.target.value as ItemMark)} style={{ fontSize: '13px' }}>
                      <option value="missing">Missing</option>
                      <option value="done">Done</option>
                      <option value="na">N/A</option>
                    </select>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

function sections(rows: ReturnType<typeof checklistView>) {
  const order: string[] = []
  const grouped = new Map<string, typeof rows>()
  for (const row of rows) {
    if (!grouped.has(row.item.section)) {
      grouped.set(row.item.section, [])
      order.push(row.item.section)
    }
    grouped.get(row.item.section)?.push(row)
  }
  return order.map((section) => [section, grouped.get(section) ?? []] as const)
}
