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
import type { FieldDef, FormDefinition } from '@/lib/housing-forms/registry'
import { requiredSignatureSlots } from '@/lib/housing-forms/registry'
import type { LimitArea } from '@/lib/housing-forms/limits'
import { inputStyle, textareaStyle, primaryBtn, secondaryBtn } from '@/components/admin/ui'
import { saveHousingDraft, signHousingForm, reviseHousingForm } from '@/app/admin/actions/housing-forms'
import { SignaturePad } from './SignaturePad'
import { CalculatorForm } from './CalculatorForm'

type SignatureRow = { slot: string; typed_name: string; signed_at: string }

export function FormEditor({
  participantId,
  caseId,
  formId,
  definition,
  initialAnswers,
  initialRestricted,
  status,
  version,
  signatures,
  canWrite,
  canRestricted,
  limits,
  limitsFromDatabase,
}: {
  participantId: string
  caseId: string
  formId: string
  definition: FormDefinition
  initialAnswers: Record<string, unknown>
  initialRestricted: Record<string, unknown>
  status: 'draft' | 'signed'
  version: number
  signatures: SignatureRow[]
  canWrite: boolean
  canRestricted: boolean
  limits: LimitArea[]
  limitsFromDatabase: boolean
}) {
  const router = useOptionalRouter()
  const locked = status === 'signed' || !canWrite
  const [answers, setAnswers] = useState<Record<string, unknown>>({ ...initialAnswers, ...initialRestricted })
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [draw, setDraw] = useState<string | null>(null)
  const [typedName, setTypedName] = useState('')
  const [slot, setSlot] = useState(definition.signatures[0]?.slot ?? '')

  function setField(key: string, value: unknown) {
    setAnswers((current) => ({ ...current, [key]: value }))
  }

  async function save(next = answers) {
    setBusy(true)
    const result = await saveHousingDraft(participantId, caseId, formId, definition.key, next)
    setBusy(false)
    setMessage(result.ok ? 'Draft saved.' : result.error)
    if (result.ok) router.refresh()
  }

  async function sign() {
    setBusy(true)
    const saved = await saveHousingDraft(participantId, caseId, formId, definition.key, answers)
    if (!saved.ok) {
      setBusy(false)
      setMessage(saved.error)
      return
    }
    const result = await signHousingForm(participantId, formId, slot, typedName, draw ?? '')
    setBusy(false)
    setMessage(result.ok ? (result.status === 'signed' ? 'Signed and locked.' : 'Signature saved. The form locks when every required signature is in.') : result.error)
    if (result.ok) router.refresh()
  }

  async function revise() {
    setBusy(true)
    const result = await reviseHousingForm(participantId, formId)
    setBusy(false)
    if (!result.ok || !result.id) {
      setMessage(result.ok ? 'Could not start a new version.' : result.error)
      return
    }
    router.push(`/admin/participants/${participantId}/forms/${result.id}`)
    router.refresh()
  }

  const required = new Set(requiredSignatureSlots(definition))

  return (
    <div data-testid="housing-form">
      <p style={{ marginTop: 0 }}>
        <Link href={`/admin/participants/${participantId}?tab=forms`}>Back to forms</Link>
      </p>
      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
        <img
          src="/vizionz-sankofa-original-logo.png"
          alt="Vizionz Sankofa"
          width={72}
          height={72}
          style={{ width: 72, height: 72, objectFit: 'contain', flex: '0 0 auto' }}
        />
        <div>
          <div style={{ fontSize: '11px', letterSpacing: '0.16em', textTransform: 'uppercase', color: '#5B2C8F', fontWeight: 600 }}>
            HOME-ARP · Version {version} · {status === 'signed' ? 'Signed' : 'Draft'}
          </div>
          <h1 style={{ fontFamily: '"DM Serif Display", Georgia, serif', fontSize: '36px', margin: '8px 0' }}>{definition.title}</h1>
        </div>
      </div>
      <p style={{ maxWidth: '680px', lineHeight: 1.5 }}>{definition.summary}</p>
      {definition.requiresSsn && (
        <p style={{ maxWidth: '680px' }}>
          The Social Security number stays in the protected record. An executive or operator export places it on the official form, and that export is recorded.
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {definition.special === 'calculator' ? (
        <CalculatorForm initial={answers} limits={limits} limitsFromDatabase={limitsFromDatabase} onChange={setAnswers} />
      ) : (
        definition.sections.map((section) => (
          <section key={section.title} style={{ marginBottom: '24px' }}>
            <h2 style={{ fontSize: '18px' }}>{section.title}</h2>
            {section.fields.map((field) => (
              <FieldInput key={field.key} field={field} value={answers[field.key]} disabled={locked} hidden={!!field.restricted && !canRestricted} onChange={(value) => setField(field.key, value)} />
            ))}
          </section>
        ))
      )}
      <h2 style={{ fontSize: '18px' }}>Signatures</h2>
      <ul>
        {definition.signatures.map((item) => {
          const signed = signatures.find((row) => row.slot === item.slot)
          return (
            <li key={item.slot}>
              {item.label}
              {required.has(item.slot) ? '' : ' (optional)'}
              {signed ? ` — ${signed.typed_name} on ${signed.signed_at.slice(0, 10)}` : ' — not signed'}
            </li>
          )
        })}
      </ul>
      {canWrite && status === 'draft' && (
        <div style={{ display: 'grid', gap: '12px', maxWidth: '560px' }}>
          <label>Who is signing
            <select style={inputStyle} value={slot} onChange={(event) => setSlot(event.target.value)}>
              {definition.signatures.map((item) => <option key={item.slot} value={item.slot}>{item.label}</option>)}
            </select>
          </label>
          <label>Typed name
            <input style={inputStyle} value={typedName} onChange={(event) => setTypedName(event.target.value)} />
          </label>
          <SignaturePad onChange={setDraw} />
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" style={secondaryBtn(busy)} disabled={busy} onClick={() => save()}>Save draft</button>
            <button type="button" style={primaryBtn(busy)} disabled={busy} onClick={sign}>Sign</button>
          </div>
        </div>
      )}
      {canWrite && status === 'signed' && (
        <button type="button" style={primaryBtn(busy)} disabled={busy} onClick={revise}>Start a new version</button>
      )}
      <p>
        <a href={`/admin/participants/${participantId}/forms/${formId}/export`}>Download the official form</a>
      </p>
    </div>
  )
}

function FieldInput({ field, value, disabled, hidden, onChange }: { field: FieldDef; value: unknown; disabled: boolean; hidden?: boolean; onChange: (value: unknown) => void }) {
  if (hidden) return null
  if (field.kind === 'textarea') {
    return <label style={block}>{field.label}<textarea style={textareaStyle} disabled={disabled} value={asString(value)} onChange={(event) => onChange(event.target.value)} /></label>
  }
  if (field.kind === 'checkbox') {
    return (
      <label style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
        <input type="checkbox" disabled={disabled} checked={value === true} onChange={(event) => onChange(event.target.checked)} />
        <span>{field.label}{field.help ? ` — ${field.help}` : ''}</span>
      </label>
    )
  }
  if (field.kind === 'radio' || field.kind === 'select') {
    return (
      <label style={block}>{field.label}
        <select style={inputStyle} disabled={disabled} value={asString(value)} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose</option>
          {(field.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
    )
  }
  if (field.kind === 'lines') {
    const rows = Array.isArray(value) ? value as Record<string, unknown>[] : []
    const columns = field.columns ?? []
    return (
      <div style={{ marginBottom: '16px' }}>
        <div>{field.label}</div>
        {rows.map((row, index) => (
          <div key={index} style={{ display: 'grid', gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`, gap: '8px', marginTop: '8px' }}>
            {columns.map((column) => (
              <input key={column.key} aria-label={column.label} placeholder={column.label} style={inputStyle} disabled={disabled} value={asString(row[column.key])} onChange={(event) => {
                const next = rows.map((item, itemIndex) => itemIndex === index ? { ...item, [column.key]: event.target.value } : item)
                onChange(next)
              }} />
            ))}
          </div>
        ))}
        {!disabled && <button type="button" onClick={() => onChange([...rows, Object.fromEntries(columns.map((column) => [column.key, '']))])} style={{ marginTop: '8px' }}>Add row</button>}
      </div>
    )
  }
  return (
    <label style={block}>{field.label}
      <input style={inputStyle} disabled={disabled} type={field.kind === 'date' ? 'date' : 'text'} inputMode={field.kind === 'money' || field.kind === 'number' ? 'decimal' : undefined} value={asString(value)} onChange={(event) => onChange(field.kind === 'number' || field.kind === 'money' ? (event.target.value === '' ? '' : Number(event.target.value)) : event.target.value)} />
      {field.help && <span style={{ display: 'block', fontSize: '12px' }}>{field.help}</span>}
    </label>
  )
}

const block = { display: 'block', marginBottom: '12px' }
function asString(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value)
}
