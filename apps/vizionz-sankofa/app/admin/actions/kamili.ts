'use server'

// VIZIONZ SANKOFA · "Promote to Kamili" for a client already in VS
// Uses the same Kamili client as the Get Help requests Promote button.
// On success the Kamili participant id is stored on the VS client record.

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAccessRole, requireOperatorOrEmployee } from '@/lib/supabase/auth'
import {
  createParticipant,
  LegacylineClientError,
  type LegacylineError,
} from '@/lib/legacyline/client'
import { canPromoteToKamili } from '@/lib/participants/new-intake'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type KamiliPromoteResult =
  | { ok: true; kamili_participant_id: string; already: boolean }
  | { ok: false; error: string; field?: string }

function friendlyKamiliError(detail: LegacylineError): string {
  if (detail.kind === 'config_missing') {
    return 'The Kamili connection is not set up for this site yet. Nothing was sent.'
  }
  return detail.message
}

/**
 * Date of birth is kept in the protected record. Returns it only when the
 * signed-in role may reveal it; the reveal is logged by the database.
 */
export async function loadClientDobForKamili(
  participantId: string,
): Promise<{ ok: true; dob: string | null } | { ok: false; error: string }> {
  const user = await requireOperatorOrEmployee()
  if (!canPromoteToKamili(getAccessRole(user))) {
    return { ok: false, error: 'Only an executive or operator can promote a client to Kamili.' }
  }
  if (!UUID.test(participantId)) return { ok: false, error: 'That client was not found.' }
  const supabase = await createClient()
  const { data } = await supabase.rpc('vs_get_sensitive', { p_participant_id: participantId, p_reveal: true })
  const value = data && typeof data === 'object' ? (data as { dob?: unknown; masked?: unknown }) : null
  const dob = value && value.masked === false && typeof value.dob === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value.dob)
    ? value.dob.slice(0, 10)
    : null
  return { ok: true, dob }
}

export async function promoteClientToKamili(
  participantId: string,
  input: { dob: string },
): Promise<KamiliPromoteResult> {
  const user = await requireOperatorOrEmployee()
  if (!canPromoteToKamili(getAccessRole(user))) {
    return { ok: false, error: 'Only an executive or operator can promote a client to Kamili. Nothing was sent.' }
  }
  if (!UUID.test(participantId)) return { ok: false, error: 'That client was not found. Nothing was sent.' }

  const supabase = await createClient()
  const { data: person, error: fetchError } = await supabase
    .from('participants')
    .select('id, first_name, last_name, email, phone_primary, legacyline_subject_id')
    .eq('id', participantId)
    .maybeSingle()
  if (fetchError || !person) return { ok: false, error: fetchError?.message ?? 'That client was not found. Nothing was sent.' }

  if (person.legacyline_subject_id) {
    return { ok: true, kamili_participant_id: String(person.legacyline_subject_id), already: true }
  }

  let dob = (input.dob ?? '').trim()
  if (!dob) {
    const stored = await loadClientDobForKamili(participantId)
    if (stored.ok && stored.dob) dob = stored.dob
  }
  if (!dob) {
    return { ok: false, error: 'Kamili needs a date of birth. Enter it to promote this client.', field: 'dob' }
  }

  let kamili
  try {
    kamili = await createParticipant({
      first_name: String(person.first_name ?? ''),
      last_name: String(person.last_name ?? ''),
      dob,
      email: (person.email as string | null) || null,
      phone: (person.phone_primary as string | null) || null,
    })
  } catch (err) {
    const detail: LegacylineError =
      err instanceof LegacylineClientError
        ? err.detail
        : { kind: 'unexpected', message: err instanceof Error ? err.message : 'Unknown error' }
    return {
      ok: false,
      error: friendlyKamiliError(detail),
      field: detail.kind === 'validation' ? detail.field : undefined,
    }
  }

  const { error: updateError } = await supabase
    .from('participants')
    .update({
      legacyline_subject_id: kamili.participant_id,
      legacyline_pushed_at: new Date().toISOString(),
    })
    .eq('id', participantId)

  if (updateError) {
    return {
      ok: false,
      error: `Kamili created the participant (${kamili.participant_id}) but the VS record could not be updated: ${updateError.message}.`,
    }
  }

  revalidatePath(`/admin/participants/${participantId}`)
  revalidatePath('/admin/participants')
  return { ok: true, kamili_participant_id: kamili.participant_id, already: false }
}
