'use server'

// VIZIONZ SANKOFA · staff "New client intake" server actions
// Creates the client directly in the VS database (not through Kamili). The
// database's own insert policy and audit trigger apply, because every call
// runs as the signed-in staff member.

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAccessRole, requireOperatorOrEmployee } from '@/lib/supabase/auth'
import { todayInMountain } from '@/lib/format/datetime'
import { openHousingForm, startHousingCase } from '@/app/admin/actions/housing-forms'
import {
  canStartIntake,
  findDuplicates,
  normalizeName,
  validateNewIntake,
  type DuplicateCandidate,
  type DuplicateMatch,
  type NewIntakeInput,
} from '@/lib/participants/new-intake'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type DuplicateCheckResult =
  | { ok: true; matches: DuplicateMatch[] }
  | { ok: false; error: string }

export type CreateIntakeResult =
  | { ok: true; participant_id: string; next_href: string; note: string | null }
  | { ok: false; error: string; duplicates?: DuplicateMatch[] }

const DENIED = 'Only an executive, operator, or case manager can start a new client intake. Nothing was saved.'

async function gate(): Promise<{ ok: true; supabase: Supabase; role: ReturnType<typeof getAccessRole> } | { ok: false; error: string }> {
  const user = await requireOperatorOrEmployee()
  const role = getAccessRole(user)
  if (!canStartIntake(role)) return { ok: false, error: DENIED }
  return { ok: true, supabase: await createClient(), role }
}

async function currentStaffId(supabase: Supabase): Promise<string | null> {
  const { data } = await supabase.rpc('vs_current_staff_id')
  return typeof data === 'string' ? data : null
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

/**
 * Finds clients with the same first and last name, then compares dates of
 * birth. Dates of birth live in the protected record, so each same-name
 * client is checked through the protected-field function. That function
 * masks the date unless asked to reveal it, and it logs every reveal.
 */
async function lookupDuplicates(
  supabase: Supabase,
  draft: { first_name: string; last_name: string; date_of_birth: string | null },
): Promise<DuplicateMatch[]> {
  const first = draft.first_name.trim()
  const last = draft.last_name.trim()
  if (!first || !last) return []

  const byName = () =>
    supabase
      .from('participants')
      .select('id, first_name, last_name, intake_date, status')
      .ilike('first_name', escapeLike(first))
      .ilike('last_name', escapeLike(last))
      .limit(200)
  const withDeleted = await byName().is('deleted_at', null)
  let rows = withDeleted.data as Record<string, unknown>[] | null
  if (withDeleted.error && /deleted_at/.test(withDeleted.error.message)) {
    rows = (await byName()).data as Record<string, unknown>[] | null
  }
  // Compare on collapsed spacing too ("Mary  Ann" vs "Mary Ann").
  rows = (rows ?? []).filter(
    (row) =>
      normalizeName(String(row.first_name ?? '')) === normalizeName(first) &&
      normalizeName(String(row.last_name ?? '')) === normalizeName(last),
  )

  const candidates: DuplicateCandidate[] = []
  for (const row of rows ?? []) {
    let dob: string | null = null
    if (draft.date_of_birth) {
      const { data } = await supabase.rpc('vs_get_sensitive', { p_participant_id: row.id, p_reveal: true })
      const value = data && typeof data === 'object' ? (data as { dob?: unknown; masked?: unknown }) : null
      if (value && value.masked === false && typeof value.dob === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value.dob)) {
        dob = value.dob.slice(0, 10)
      }
    }
    candidates.push({
      id: String(row.id),
      first_name: String(row.first_name ?? ''),
      last_name: String(row.last_name ?? ''),
      intake_date: (row.intake_date as string | null) ?? null,
      status: (row.status as string | null) ?? null,
      dob,
      dob_year: null,
    })
  }
  return findDuplicates(draft, candidates)
}

export async function checkIntakeDuplicates(input: {
  first_name: string
  last_name: string
  date_of_birth: string
}): Promise<DuplicateCheckResult> {
  const allowed = await gate()
  if (!allowed.ok) return allowed
  const matches = await lookupDuplicates(allowed.supabase, {
    first_name: input.first_name ?? '',
    last_name: input.last_name ?? '',
    date_of_birth: /^\d{4}-\d{2}-\d{2}$/.test(input.date_of_birth ?? '') ? input.date_of_birth : null,
  })
  return { ok: true, matches }
}

export async function createClientFromIntake(input: NewIntakeInput): Promise<CreateIntakeResult> {
  const allowed = await gate()
  if (!allowed.ok) return allowed
  const { supabase, role } = allowed

  const checked = validateNewIntake(input, todayInMountain())
  if (!checked.ok) return checked
  const value = checked.value

  const staffId = await currentStaffId(supabase)
  let caseManager = value.case_manager_id
  if (role === 'case_manager') {
    // The database only lets a case manager add a client assigned to themselves.
    if (!staffId) {
      return { ok: false, error: 'Your login is not linked to a staff record yet, so you cannot add clients. Ask an executive to link it. Nothing was saved.' }
    }
    if (caseManager && caseManager !== staffId) {
      return { ok: false, error: 'Case managers can only add clients to their own caseload. Nothing was saved.' }
    }
    caseManager = staffId
  }
  if (caseManager) {
    const { data: staff } = await supabase.from('staff').select('id').eq('id', caseManager).eq('is_active', true).maybeSingle()
    if (!staff) return { ok: false, error: 'That case manager is not on the active staff list. Choose another. Nothing was saved.' }
  }

  if (!value.confirm_duplicate) {
    const duplicates = await lookupDuplicates(supabase, value)
    if (duplicates.length > 0) {
      return {
        ok: false,
        error: 'This person may already be a client. Open the existing record, or confirm to add a separate record.',
        duplicates,
      }
    }
  }

  const payload: Record<string, unknown> = {
    first_name: value.first_name,
    last_name: value.last_name,
    preferred_name: value.preferred_name,
    phone_primary: value.phone_primary,
    email: value.email,
    address_line1: value.address_line1,
    city: value.city,
    state: value.state,
    zip: value.zip,
    household_size: value.household_size,
    referral_source: value.referral_source,
    intake_notes: value.intake_notes,
    primary_case_manager_id: caseManager,
    status: 'intake',
    intake_date: todayInMountain(),
  }
  if (value.service_county) payload.service_county = value.service_county
  if (staffId) payload.created_by = staffId
  // The database moves the date of birth into the protected record on insert.
  if (value.date_of_birth) payload.date_of_birth = value.date_of_birth

  const { data: created, error } = await supabase.from('participants').insert(payload).select('id').single()
  if (error || !created) {
    const message = error?.code === '42501'
      ? 'Your account is not allowed to add this client. Nothing was saved.'
      : (error?.message ?? 'The client could not be saved.')
    return { ok: false, error: message }
  }
  const participantId = String(created.id)

  let nextHref = `/admin/participants/${participantId}`
  let note: string | null = null
  if (value.next_step === 'housing_forms' || value.next_step === 'application') {
    nextHref = `/admin/participants/${participantId}?tab=forms`
  }
  if (value.next_step === 'application' && value.housing_assistance && value.service_county) {
    const started = await startHousingCase(participantId, value.housing_assistance, value.service_county)
    if (started.ok && started.id) {
      const opened = await openHousingForm(participantId, started.id, 'rrhp_application')
      if (opened.ok && opened.id) {
        nextHref = `/admin/participants/${participantId}/forms/${opened.id}`
      } else {
        note = opened.ok ? null : `The client was saved, but the RR-HP Application did not open: ${opened.error}`
      }
    } else {
      note = started.ok ? null : `The client was saved, but the housing file did not start: ${started.error}`
    }
  }

  revalidatePath('/admin/participants')
  revalidatePath('/admin')
  return { ok: true, participant_id: participantId, next_href: nextHref, note }
}
