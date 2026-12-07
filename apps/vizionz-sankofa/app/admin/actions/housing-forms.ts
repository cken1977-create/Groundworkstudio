'use server'

// Housing form writes. The database functions are the security check;
// this file only turns their errors into sentences staff can read.

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAccessRole, requireOperatorOrEmployee } from '@/lib/supabase/auth'
import { canReadRestricted, canWriteHousing, splitRestricted } from '@/lib/housing-forms/access'
import { autofill, casePatchFromAnswers, type ClientFile, type HousingCaseFile, type PriorForm } from '@/lib/housing-forms/autofill'
import { formByKey, requiredSignatureSlots, restrictedKeys } from '@/lib/housing-forms/registry'
import { housingSchemaMissing } from '@/lib/housing-forms/load'

export type HousingActionResult = { ok: true; id?: string; status?: string } | { ok: false; error: string }

function explain(error: { code?: string; message: string }): string {
  if (housingSchemaMissing(error.message)) {
    return 'Housing forms are not available until the database update is applied. Nothing was saved.'
  }
  if (error.code === '42501' || /not allowed/i.test(error.message)) {
    return 'You can only change forms for people on your own caseload. Nothing was saved.'
  }
  if (/signed and locked/i.test(error.message)) {
    return 'This form is signed and locked. Start a new version to change it. Nothing was overwritten.'
  }
  if (/social security|date of birth/i.test(error.message)) {
    return 'Social Security numbers and dates of birth stay in the protected record. They were not saved on the form.'
  }
  return error.message
}

async function gateWrite(): Promise<{ ok: true } | HousingActionResult> {
  const user = await requireOperatorOrEmployee()
  if (!canWriteHousing(getAccessRole(user), true)) {
    return { ok: false, error: 'This account can view forms but cannot change them. Nothing was saved.' }
  }
  return { ok: true }
}

function refresh(participantId: string, formId?: string) {
  revalidatePath(`/admin/participants/${participantId}`)
  if (formId) revalidatePath(`/admin/participants/${participantId}/forms/${formId}`)
}

export async function startHousingCase(
  participantId: string,
  assistance: 'rapid_rehousing' | 'homeless_prevention',
  county: 'bernalillo' | 'lea' | 'other',
): Promise<HousingActionResult> {
  const allowed = await gateWrite()
  if (!allowed.ok) return allowed
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('vs_housing_start_case', {
    p_participant_id: participantId,
    p_assistance: assistance,
    p_county: county,
  })
  if (error) return { ok: false, error: explain(error) }
  refresh(participantId)
  return { ok: true, id: String(data) }
}

export async function openHousingForm(participantId: string, caseId: string, formKey: string): Promise<HousingActionResult> {
  const user = await requireOperatorOrEmployee()
  const form = formByKey(formKey)
  if (!form) return { ok: false, error: 'That form is not part of this packet.' }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('vs_housing_open_form', { p_case_id: caseId, p_form_key: formKey })
  if (error) return { ok: false, error: explain(error) }
  const formId = String(data)
  const { data: row } = await supabase
    .from('vs_housing_forms')
    .select('status, answers')
    .eq('id', formId)
    .maybeSingle()
  const answers = (row?.answers ?? {}) as Record<string, unknown>
  const empty = row?.status === 'draft' && Object.keys(answers).length === 0
  if (empty && canWriteHousing(getAccessRole(user), true)) {
    const filled = await buildAutofill(supabase, participantId, caseId, formKey, getAccessRole(user))
    if (filled) {
      const split = splitRestricted({ ...filled.answers, ...filled.restricted }, restrictedKeys(form))
      await supabase.rpc('vs_housing_save_draft', {
        p_form_id: formId,
        p_answers: split.answers,
        p_restricted: split.restricted,
      })
    }
  }
  refresh(participantId, formId)
  return { ok: true, id: formId }
}

async function buildAutofill(
  supabase: Awaited<ReturnType<typeof createClient>>,
  participantId: string,
  caseId: string,
  formKey: string,
  role: ReturnType<typeof getAccessRole>,
): Promise<{ answers: Record<string, unknown>; restricted: Record<string, unknown> } | null> {
  const [{ data: person }, { data: family }, { data: housing }, { data: priors }] = await Promise.all([
    supabase.from('participants').select('first_name, last_name, preferred_name, phone_primary, email, address_line1, address_line2, city, state, zip, household_size, date_of_birth, service_county').eq('id', participantId).maybeSingle(),
    supabase.from('participant_family_members').select('member_name, relationship, date_of_birth').eq('participant_id', participantId),
    supabase.from('vs_housing_cases').select('assistance_type, county, landlord_name, landlord_phone, landlord_address, unit_address, unit_city, unit_state, unit_zip, bedrooms, contract_rent, started_on').eq('id', caseId).maybeSingle(),
    supabase.from('vs_housing_forms').select('form_key, answers, signed_at, updated_at, id').eq('case_id', caseId).order('updated_at', { ascending: false }),
  ])
  if (!person || !housing) {
    const personRetry = person ?? (await supabase.from('participants').select('first_name, last_name, preferred_name, phone_primary, email, address_line1, address_line2, city, state, zip, household_size, date_of_birth').eq('id', participantId).maybeSingle()).data
    if (!personRetry || !housing) return null
    return autofill(formKey, toClient(personRetry, family ?? [], null), toCase(housing), await toPriors(supabase, role, priors ?? []), new Date().toISOString().slice(0, 10))
  }
  const user = await requireOperatorOrEmployee()
  return autofill(
    formKey,
    toClient(person, family ?? [], user.operator.display_name),
    toCase(housing),
    await toPriors(supabase, role, priors ?? []),
    new Date().toISOString().slice(0, 10),
  )
}

function toClient(person: Record<string, unknown>, family: Record<string, unknown>[], staffName: string | null): ClientFile {
  return {
    firstName: String(person.first_name ?? ''),
    lastName: String(person.last_name ?? ''),
    preferredName: (person.preferred_name as string | null) ?? null,
    phone: (person.phone_primary as string | null) ?? null,
    email: (person.email as string | null) ?? null,
    addressLine1: (person.address_line1 as string | null) ?? null,
    addressLine2: (person.address_line2 as string | null) ?? null,
    city: (person.city as string | null) ?? null,
    state: (person.state as string | null) ?? null,
    zip: (person.zip as string | null) ?? null,
    county: (person.service_county as string | null) ?? null,
    householdSize: (person.household_size as number | null) ?? null,
    dateOfBirth: (person.date_of_birth as string | null) ?? null,
    members: family.map((member) => ({
      name: String(member.member_name ?? ''),
      relationship: (member.relationship as string | null) ?? null,
      dateOfBirth: (member.date_of_birth as string | null) ?? null,
    })),
    staffName,
  }
}

function toCase(housing: Record<string, unknown>): HousingCaseFile {
  return {
    assistanceType: housing.assistance_type as HousingCaseFile['assistanceType'],
    county: (housing.county as string | null) ?? null,
    landlordName: (housing.landlord_name as string | null) ?? null,
    landlordPhone: (housing.landlord_phone as string | null) ?? null,
    landlordAddress: (housing.landlord_address as string | null) ?? null,
    unitAddress: (housing.unit_address as string | null) ?? null,
    unitCity: (housing.unit_city as string | null) ?? null,
    unitState: (housing.unit_state as string | null) ?? null,
    unitZip: (housing.unit_zip as string | null) ?? null,
    bedrooms: (housing.bedrooms as number | null) ?? null,
    contractRent: housing.contract_rent === null || housing.contract_rent === undefined ? null : Number(housing.contract_rent),
    startedOn: (housing.started_on as string | null) ?? null,
  }
}

async function toPriors(
  supabase: Awaited<ReturnType<typeof createClient>>,
  role: ReturnType<typeof getAccessRole>,
  rows: Record<string, unknown>[],
): Promise<PriorForm[]> {
  const priors: PriorForm[] = []
  for (const row of rows) {
    const prior: PriorForm = {
      formKey: String(row.form_key),
      answers: (row.answers ?? {}) as Record<string, unknown>,
      signedAt: (row.signed_at as string | null) ?? null,
      updatedAt: (row.updated_at as string | null) ?? null,
    }
    if (canReadRestricted(role, true) && row.id) {
      const { data } = await supabase.rpc('vs_housing_read_restricted', { p_form_id: row.id })
      if (data && typeof data === 'object') prior.restricted = data as Record<string, unknown>
    }
    priors.push(prior)
  }
  return priors
}

export async function saveHousingDraft(
  participantId: string,
  caseId: string,
  formId: string,
  formKey: string,
  answers: Record<string, unknown>,
): Promise<HousingActionResult> {
  const allowed = await gateWrite()
  if (!allowed.ok) return allowed
  const form = formByKey(formKey)
  if (!form) return { ok: false, error: 'That form is not part of this packet.' }
  const split = splitRestricted(answers, restrictedKeys(form))
  const supabase = await createClient()
  const { error } = await supabase.rpc('vs_housing_save_draft', {
    p_form_id: formId,
    p_answers: split.answers,
    p_restricted: split.restricted,
  })
  if (error) return { ok: false, error: explain(error) }
  const patch = casePatchFromAnswers(split.answers)
  if (Object.keys(patch).length > 0) {
    await supabase.rpc('vs_housing_save_case', {
      p_case_id: caseId,
      p_patch: {
        landlord_name: patch.landlordName,
        landlord_phone: patch.landlordPhone,
        landlord_address: patch.landlordAddress,
        unit_address: patch.unitAddress,
        unit_city: patch.unitCity,
        unit_state: patch.unitState,
        unit_zip: patch.unitZip,
        bedrooms: patch.bedrooms,
        contract_rent: patch.contractRent,
        county: patch.county,
      },
    })
  }
  refresh(participantId, formId)
  return { ok: true, id: formId, status: 'draft' }
}

export async function signHousingForm(
  participantId: string,
  formId: string,
  slot: string,
  typedName: string,
  image: string,
): Promise<HousingActionResult> {
  const allowed = await gateWrite()
  if (!allowed.ok) return allowed
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('vs_housing_sign', {
    p_form_id: formId,
    p_slot: slot,
    p_typed_name: typedName,
    p_image: image,
  })
  if (error) return { ok: false, error: explain(error) }
  refresh(participantId, formId)
  return { ok: true, id: formId, status: String(data) }
}

export async function reviseHousingForm(participantId: string, formId: string): Promise<HousingActionResult> {
  const allowed = await gateWrite()
  if (!allowed.ok) return allowed
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('vs_housing_revise', { p_form_id: formId })
  if (error) return { ok: false, error: explain(error) }
  refresh(participantId, String(data))
  return { ok: true, id: String(data), status: 'draft' }
}

export async function setChecklistMark(
  participantId: string,
  caseId: string,
  itemKey: string,
  state: 'done' | 'missing' | 'na',
): Promise<HousingActionResult> {
  const allowed = await gateWrite()
  if (!allowed.ok) return allowed
  const supabase = await createClient()
  const { error } = await supabase.rpc('vs_housing_set_mark', {
    p_case_id: caseId,
    p_item_key: itemKey,
    p_state: state,
  })
  if (error) return { ok: false, error: explain(error) }
  refresh(participantId)
  return { ok: true }
}

export { requiredSignatureSlots }
