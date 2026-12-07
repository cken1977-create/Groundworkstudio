// VIZIONZ SANKOFA · /admin/participants/new · staff "New client intake"
// For a walk-in or a client sitting with staff. Creates the client in VS,
// then goes on to the client's housing intake form.

import { requireOperatorOrEmployee, touchLastActive, getAccessRole } from '@/lib/supabase/auth'
import { createClient } from '@/lib/supabase/server'
import { AdminCrumbs } from '@/components/admin/nav/AdminCrumbs'
import { canStartIntake } from '@/lib/participants/new-intake'
import { NewClientIntakeForm, type StaffOption } from './NewClientIntakeForm'

export const dynamic = 'force-dynamic'

export default async function NewClientIntakePage() {
  const user = await requireOperatorOrEmployee()
  void touchLastActive(user.id)
  const role = getAccessRole(user)

  const crumbs = (
    <AdminCrumbs
      trail={[{ label: 'Participants', href: '/admin/participants' }, { label: 'New client intake' }]}
      fallbackHref="/admin/participants"
      fallbackLabel="Participants"
    />
  )

  if (!canStartIntake(role)) {
    return (
      <div>
        {crumbs}
        <h1 style={titleStyle}>New client intake</h1>
        <p>This account can view clients but cannot add new ones.</p>
      </div>
    )
  }

  const supabase = await createClient()
  const [{ data: staffData }, { data: myStaff }] = await Promise.all([
    supabase.from('staff').select('id, full_name, first_name, last_name').eq('is_active', true).order('full_name', { ascending: true }),
    supabase.rpc('vs_current_staff_id'),
  ])
  const staff: StaffOption[] = ((staffData ?? []) as { id: string; full_name: string | null; first_name: string; last_name: string }[]).map((s) => ({
    id: s.id,
    name: s.full_name?.trim() || `${s.first_name} ${s.last_name}`.trim(),
  }))
  const myStaffId = typeof myStaff === 'string' ? myStaff : null

  return (
    <div>
      {crumbs}
      <div style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#5B2C8F', marginBottom: '12px', fontFamily: 'ui-monospace, Menlo, monospace' }}>
        Case management
      </div>
      <h1 style={titleStyle}>New client intake</h1>
      <p style={{ fontSize: '16px', lineHeight: 1.6, color: 'rgba(10, 10, 10, 0.65)', maxWidth: '640px', marginBottom: '28px' }}>
        Start a new client here, for a walk-in or someone sitting with you. Saving creates the client record, then takes you to their housing intake form.
      </p>
      <NewClientIntakeForm staff={staff} isCaseManager={role === 'case_manager'} myStaffId={myStaffId} />
    </div>
  )
}

const titleStyle = {
  fontSize: '36px',
  lineHeight: 1.15,
  fontWeight: 600,
  color: '#0A0A0A',
  marginBottom: '12px',
  fontFamily: '"DM Serif Display", Georgia, serif',
} as const
