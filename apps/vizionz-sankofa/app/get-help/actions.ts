// VIZIONZ SANKOFA · /get-help · server actions
// Handles intake form submissions: validates server-side, writes to
// intake_requests table, then emails staff (lib/notify/intake-email).
//
// Substrate-honest discipline: the DB insert is the authoritative
// "request received" event. Email notification is best-effort —
// if the email fails, the row still exists for operator review.

'use server'

import { createClient } from '@/lib/supabase/server'
import { sendIntakeNotification } from '@/lib/notify/intake-email'
import { isIntakeRequestType, programNote, validateIntake } from '@/lib/programs/apply'

type IntakeSubmission = {
  full_name: string
  email: string
  phone: string | null
  request_type: string
  details: string | null
  consent_given: boolean
  program_slug?: string | null
  client_request_id?: string | null
}

type ActionResult =
  | { ok: true; id: string; duplicate?: boolean; programName: string | null; programLinked: 'saved' | 'noted' | 'none' }
  | { ok: false; error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function submitIntakeRequest(
  submission: IntakeSubmission
): Promise<ActionResult> {
  // ─── Server-side validation ─────────────────────────────────────────

  const invalid = validateIntake({
    full_name: submission.full_name,
    email: submission.email,
    phone: submission.phone ?? '',
    request_type: submission.request_type,
    details: submission.details ?? '',
    consent_given: submission.consent_given,
  })
  if (invalid) return { ok: false, error: invalid }
  if (!isIntakeRequestType(submission.request_type)) {
    return { ok: false, error: 'Please select what we can help with.' }
  }

  // ─── DB insert ──────────────────────────────────────────────────────

  const supabase = await createClient()
  const slug = submission.program_slug?.trim() || ''
  let programId: string | null = null
  let programName: string | null = null
  if (slug) {
    const { data: program, error: programError } = await supabase
      .from('programs')
      .select('id, name')
      .eq('slug', slug)
      .eq('is_public', true)
      .eq('is_active', true)
      .maybeSingle()
    if (programError || !program) {
      return { ok: false, error: 'That program was not found. Nothing was saved. You can send a general request from Get Help.' }
    }
    programId = program.id as string
    programName = program.name as string
  }

  // Anonymous visitors may INSERT but not SELECT intake_requests (RLS), so
  // the id is chosen here and the insert asks for no row back. The same id
  // on a repeat click hits the primary key and does not create a second row.
  const id = submission.client_request_id && UUID.test(submission.client_request_id)
    ? submission.client_request_id
    : crypto.randomUUID()
  const details = programName ? programNote(programName, submission.details ?? '') : submission.details
  const base = {
    id,
    full_name: submission.full_name,
    email: submission.email,
    phone: submission.phone,
    request_type: submission.request_type,
    details,
    consent_given: submission.consent_given,
  }
  let programLinked: 'saved' | 'noted' | 'none' = programId ? 'saved' : 'none'
  const withProgram = programId ? { ...base, program_id: programId } : base
  let { error: insertError } = await supabase.from('intake_requests').insert(withProgram as typeof base)
  if (insertError && programId && /program_id/i.test(insertError.message)) {
    programLinked = 'noted'
    ;({ error: insertError } = await supabase.from('intake_requests').insert(base))
  }
  if (insertError && insertError.code === '23505') {
    return { ok: true, id, duplicate: true, programName, programLinked }
  }
  const inserted = insertError ? null : { id }

  if (insertError || !inserted) {
    console.error('Intake insert failed:', insertError)
    return {
      ok: false,
      error:
        'We couldn’t save your request right now. Please try again in a moment.',
    }
  }

  // ─── Operator notification (best-effort, non-blocking on failure) ───

  await sendIntakeNotification({
    source: 'get_help',
    intakeId: inserted.id,
    full_name: submission.full_name,
    email: submission.email,
    phone: submission.phone,
    request_type: submission.request_type,
    details,
  })

  return { ok: true, id: inserted.id, programName, programLinked }
}
