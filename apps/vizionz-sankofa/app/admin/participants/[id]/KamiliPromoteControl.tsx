'use client'

// "Promote to Kamili" on a client record. Same Kamili call as the Get Help
// requests Promote button; on success the Kamili id is saved on this client.

import { useRouter } from 'next/navigation'
import { useState, useTransition, type CSSProperties } from 'react'
import { loadClientDobForKamili, promoteClientToKamili } from '@/app/admin/actions/kamili'

export function KamiliPromoteControl({
  participantId,
  participantName,
  kamiliId,
}: {
  participantId: string
  participantName: string
  kamiliId: string | null
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [dob, setDob] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(kamiliId)
  const [pending, startTransition] = useTransition()

  if (done) {
    return <span style={pill}>In Kamili</span>
  }

  function openForm() {
    setError(null)
    setOpen(true)
    startTransition(async () => {
      const result = await loadClientDobForKamili(participantId)
      if (result.ok && result.dob) setDob(result.dob)
    })
  }

  function submit() {
    setError(null)
    startTransition(async () => {
      const result = await promoteClientToKamili(participantId, { dob })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDone(result.kamili_participant_id)
      setOpen(false)
      router.refresh()
    })
  }

  if (!open) {
    return (
      <button type="button" onClick={openForm} style={button}>
        Promote to Kamili →
      </button>
    )
  }

  return (
    <div style={panel}>
      <div style={kicker}>Promote to Kamili</div>
      <p style={{ fontSize: '13px', color: 'rgba(10,10,10,0.65)', margin: 0, lineHeight: 1.5 }}>
        Sends {participantName} to Kamili with their name, date of birth, phone, and email. The client record here stays as it is.
      </p>
      <label style={{ fontSize: '13px', fontWeight: 600, display: 'flex', flexDirection: 'column', gap: '6px' }}>
        Date of birth (required by Kamili)
        <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} disabled={pending} style={input} />
      </label>
      {error && <p role="alert" style={{ color: '#CE1126', fontSize: '13px', margin: 0 }}>{error}</p>}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" onClick={submit} disabled={pending || !dob} style={{ ...button, background: '#0A2548', color: '#FFFFFF' }}>
          {pending ? 'Sending…' : 'Promote'}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} style={button}>
          Cancel
        </button>
      </div>
    </div>
  )
}

const button: CSSProperties = {
  padding: '8px 14px',
  fontSize: '12px',
  fontWeight: 600,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: '#0A2548',
  background: 'transparent',
  border: '1px solid #0A2548',
  borderRadius: '4px',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const panel: CSSProperties = {
  flexBasis: '100%',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  padding: '14px 16px',
  border: '1px solid rgba(10, 36, 72, 0.2)',
  borderLeft: '3px solid #0A2548',
  maxWidth: '460px',
}

const kicker: CSSProperties = {
  fontSize: '10px',
  fontWeight: 600,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: '#0A2548',
  fontFamily: 'ui-monospace, Menlo, monospace',
}

const input: CSSProperties = {
  padding: '8px 10px',
  fontSize: '14px',
  border: '1px solid rgba(10, 10, 10, 0.2)',
  borderRadius: '4px',
  fontFamily: 'inherit',
}

const pill: CSSProperties = {
  fontSize: '11px',
  fontWeight: 600,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  padding: '4px 10px',
  borderRadius: '4px',
  background: 'rgba(10, 10, 10, 0.85)',
  color: '#FFFFFF',
  fontFamily: 'ui-monospace, Menlo, monospace',
}
