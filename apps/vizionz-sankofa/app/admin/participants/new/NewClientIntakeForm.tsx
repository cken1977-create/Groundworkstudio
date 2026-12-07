'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type CSSProperties, type ReactNode } from 'react'
import { checkIntakeDuplicates, createClientFromIntake } from '@/app/admin/actions/new-intake'
import { REFERRAL_SOURCE_LABELS } from '../types'
import { REFERRAL_SOURCES, type DuplicateMatch, type NewIntakeInput } from '@/lib/participants/new-intake'

export type StaffOption = { id: string; name: string }

const EMPTY: NewIntakeInput = {
  first_name: '',
  last_name: '',
  preferred_name: '',
  date_of_birth: '',
  phone_primary: '',
  email: '',
  address_line1: '',
  city: '',
  state: 'NM',
  zip: '',
  household_size: '',
  service_county: '',
  referral_source: 'walk_in',
  intake_notes: '',
  case_manager_id: '',
  housing_assistance: '',
  next_step: 'housing_forms',
  confirm_duplicate: false,
}

export function NewClientIntakeForm({
  staff,
  isCaseManager,
  myStaffId,
}: {
  staff: StaffOption[]
  isCaseManager: boolean
  myStaffId: string | null
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<NewIntakeInput>({
    ...EMPTY,
    case_manager_id: isCaseManager && myStaffId ? myStaffId : '',
  })
  const [duplicates, setDuplicates] = useState<DuplicateMatch[] | null>(null)
  const [checkedKey, setCheckedKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const key = `${draft.first_name}|${draft.last_name}|${draft.date_of_birth}`.toLowerCase()

  function update<K extends keyof NewIntakeInput>(field: K, value: NewIntakeInput[K]) {
    setDraft((prev) => ({ ...prev, [field]: value }))
  }

  function checkDuplicates() {
    setError(null)
    startTransition(async () => {
      const result = await checkIntakeDuplicates({
        first_name: draft.first_name,
        last_name: draft.last_name,
        date_of_birth: draft.date_of_birth,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDuplicates(result.matches)
      setCheckedKey(key)
    })
  }

  function save(confirmDuplicate: boolean) {
    setError(null)
    if (!draft.first_name.trim() || !draft.last_name.trim()) {
      setError('First name and last name are required.')
      return
    }
    startTransition(async () => {
      const result = await createClientFromIntake({ ...draft, confirm_duplicate: confirmDuplicate })
      if (!result.ok) {
        setError(result.error)
        if (result.duplicates) {
          setDuplicates(result.duplicates)
          setCheckedKey(key)
        }
        return
      }
      if (result.note) window.alert(result.note)
      router.push(result.next_href)
    })
  }

  const showDuplicates = duplicates !== null && checkedKey === key
  const hasDuplicates = showDuplicates && duplicates.length > 0
  const applicationBlocked = draft.next_step === 'application' && (!draft.housing_assistance || !draft.service_county)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save(false)
      }}
      style={{ maxWidth: '760px', background: '#FFFFFF', border: '1px solid rgba(10,10,10,0.08)', padding: '28px' }}
    >
      <Section title="Client">
        <Row>
          <Field label="First name *">
            <input value={draft.first_name} onChange={(e) => update('first_name', e.target.value)} style={inputStyle} autoComplete="off" required />
          </Field>
          <Field label="Last name *">
            <input value={draft.last_name} onChange={(e) => update('last_name', e.target.value)} style={inputStyle} autoComplete="off" required />
          </Field>
        </Row>
        <Row>
          <Field label="Preferred name">
            <input value={draft.preferred_name} onChange={(e) => update('preferred_name', e.target.value)} style={inputStyle} autoComplete="off" />
          </Field>
          <Field label="Date of birth">
            <input type="date" value={draft.date_of_birth} onChange={(e) => update('date_of_birth', e.target.value)} style={inputStyle} />
          </Field>
        </Row>
        <div style={{ marginBottom: '8px' }}>
          <button type="button" onClick={checkDuplicates} disabled={pending || !draft.first_name.trim() || !draft.last_name.trim()} style={secondaryBtn}>
            Check for an existing client
          </button>
        </div>
        {showDuplicates && !hasDuplicates && (
          <p role="status" style={noticeStyle}>No client with this name was found.</p>
        )}
        {hasDuplicates && (
          <div role="alert" style={{ ...noticeStyle, borderLeft: '3px solid #CE1126' }}>
            <strong>This person may already be a client.</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: '18px' }}>
              {duplicates.map((match) => (
                <li key={match.id} style={{ marginBottom: '6px' }}>
                  <Link href={`/admin/participants/${match.id}`} style={{ color: '#0A2548', fontWeight: 600 }}>{match.name}</Link>
                  {' · '}{match.reason}
                  {match.intake_date ? ` · intake ${match.intake_date}` : ''}
                </li>
              ))}
            </ul>
            <p style={{ margin: '8px 0 0', fontSize: '13px' }}>
              Open the existing record if it is the same person. If it is someone different, use “Add as a separate client”.
            </p>
          </div>
        )}
      </Section>

      <Section title="Contact">
        <Row>
          <Field label="Phone">
            <input type="tel" value={draft.phone_primary} onChange={(e) => update('phone_primary', e.target.value)} style={inputStyle} autoComplete="off" />
          </Field>
          <Field label="Email">
            <input type="email" value={draft.email} onChange={(e) => update('email', e.target.value)} style={inputStyle} autoComplete="off" />
          </Field>
        </Row>
        <Field label="Street address">
          <input value={draft.address_line1} onChange={(e) => update('address_line1', e.target.value)} style={inputStyle} autoComplete="off" />
        </Field>
        <Row>
          <Field label="City">
            <input value={draft.city} onChange={(e) => update('city', e.target.value)} style={inputStyle} autoComplete="off" />
          </Field>
          <Field label="State">
            <input value={draft.state} onChange={(e) => update('state', e.target.value)} style={{ ...inputStyle, maxWidth: '100px' }} autoComplete="off" />
          </Field>
          <Field label="ZIP">
            <input value={draft.zip} onChange={(e) => update('zip', e.target.value)} style={{ ...inputStyle, maxWidth: '120px' }} autoComplete="off" />
          </Field>
        </Row>
      </Section>

      <Section title="Intake">
        <Row>
          <Field label="Household size">
            <input type="number" min={1} max={30} value={draft.household_size} onChange={(e) => update('household_size', e.target.value)} style={inputStyle} />
          </Field>
          <Field label="County">
            <select value={draft.service_county} onChange={(e) => update('service_county', e.target.value)} style={inputStyle}>
              <option value="">Not recorded</option>
              <option value="bernalillo">Bernalillo County</option>
              <option value="lea">Lea County</option>
              <option value="other">Other county</option>
            </select>
          </Field>
        </Row>
        <Row>
          <Field label="How were they referred?">
            <select value={draft.referral_source} onChange={(e) => update('referral_source', e.target.value)} style={inputStyle}>
              {REFERRAL_SOURCES.map((source) => (
                <option key={source} value={source}>{REFERRAL_SOURCE_LABELS[source]}</option>
              ))}
            </select>
          </Field>
          <Field label="Case manager">
            {isCaseManager ? (
              <input value={staff.find((s) => s.id === myStaffId)?.name ?? 'You'} readOnly style={{ ...inputStyle, background: '#F6F6F6' }} />
            ) : (
              <select value={draft.case_manager_id} onChange={(e) => update('case_manager_id', e.target.value)} style={inputStyle}>
                <option value="">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
          </Field>
        </Row>
        <Field label="Intake notes">
          <textarea value={draft.intake_notes} onChange={(e) => update('intake_notes', e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />
        </Field>
      </Section>

      <Section title="After saving">
        <Row>
          <Field label="Housing assistance">
            <select value={draft.housing_assistance} onChange={(e) => update('housing_assistance', e.target.value)} style={inputStyle}>
              <option value="">Not yet</option>
              <option value="homeless_prevention">Homeless prevention</option>
              <option value="rapid_rehousing">Rapid rehousing</option>
            </select>
          </Field>
          <Field label="Go to">
            <select value={draft.next_step} onChange={(e) => update('next_step', e.target.value as NewIntakeInput['next_step'])} style={inputStyle}>
              <option value="housing_forms">Client’s housing forms</option>
              <option value="application">RR-HP Application (starts the housing file)</option>
              <option value="record">Client record</option>
            </select>
          </Field>
        </Row>
        {applicationBlocked && (
          <p style={{ fontSize: '13px', color: 'rgba(10,10,10,0.65)' }}>
            To open the RR-HP Application, choose the housing assistance and the county.
          </p>
        )}
      </Section>

      {error && <p role="alert" style={{ color: '#CE1126', fontSize: '14px' }}>{error}</p>}

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '8px' }}>
        {hasDuplicates ? (
          <button type="button" onClick={() => save(true)} disabled={pending || applicationBlocked} style={primaryBtn}>
            {pending ? 'Saving…' : 'Add as a separate client'}
          </button>
        ) : (
          <button type="submit" disabled={pending || applicationBlocked} style={primaryBtn}>
            {pending ? 'Saving…' : 'Save and continue'}
          </button>
        )}
        <Link href="/admin/participants" style={{ ...secondaryBtn, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Cancel</Link>
      </div>
    </form>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset style={{ border: 'none', padding: 0, margin: '0 0 24px' }}>
      <legend style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(10,10,10,0.5)', marginBottom: '12px', fontFamily: 'ui-monospace, Menlo, monospace' }}>{title}</legend>
      {children}
    </fieldset>
  )
}

function Row({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>{children}</div>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 220px', marginBottom: '14px', fontSize: '13px', fontWeight: 600, color: '#0A0A0A' }}>
      {label}
      {children}
    </label>
  )
}

const inputStyle: CSSProperties = {
  padding: '10px 12px',
  border: '1px solid rgba(10, 10, 10, 0.2)',
  borderRadius: '6px',
  fontSize: '15px',
  color: '#0A0A0A',
  background: '#FFFFFF',
  fontFamily: 'inherit',
  width: '100%',
  boxSizing: 'border-box',
}

const primaryBtn: CSSProperties = {
  padding: '12px 20px',
  border: '1px solid #0A0A0A',
  background: '#0A0A0A',
  color: '#FFFFFF',
  borderRadius: '6px',
  fontSize: '14px',
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const secondaryBtn: CSSProperties = {
  padding: '10px 16px',
  border: '1px solid rgba(10, 10, 10, 0.2)',
  background: '#FFFFFF',
  color: '#0A0A0A',
  borderRadius: '6px',
  fontSize: '14px',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const noticeStyle: CSSProperties = {
  background: '#FAF7F2',
  padding: '12px 14px',
  fontSize: '14px',
  lineHeight: 1.5,
  margin: '4px 0 8px',
}
