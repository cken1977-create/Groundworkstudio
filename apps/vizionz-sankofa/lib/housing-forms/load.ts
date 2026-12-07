// Server-side reads for the housing file. Writes go through the database functions.

import type { SupabaseClient } from '@supabase/supabase-js'
import { LIMITS_2026, type LimitArea } from './limits'
import { formByKey, requiredSignatureSlots } from './registry'
import { latestByCaseAndForm, queueCounts, type QueueCounts } from './queue'

export type HousingCaseRow = {
  id: string
  assistance_type: 'rapid_rehousing' | 'homeless_prevention'
  county: 'bernalillo' | 'lea' | 'other'
  status: string
  started_on: string | null
  landlord_name: string | null
  landlord_phone: string | null
  landlord_address: string | null
  unit_address: string | null
  unit_city: string | null
  unit_state: string | null
  unit_zip: string | null
  bedrooms: number | null
  contract_rent: number | string | null
}

export type HousingFormRow = {
  id: string
  case_id: string
  participant_id: string
  form_key: string
  version: number
  status: 'draft' | 'signed'
  answers: Record<string, unknown>
  signed_at: string | null
  updated_at: string
  supersedes_id: string | null
}

export type HousingSignatureRow = {
  id: string
  form_id: string
  slot: string
  typed_name: string
  signature_image: string
  signed_at: string
}

export function housingSchemaMissing(message: string): boolean {
  return /vs_housing_|vs_ami_fmr|schema cache|does not exist|Could not find the/i.test(message)
}

export async function loadHousingCase(supabase: SupabaseClient, participantId: string): Promise<
  | { available: false }
  | { available: true; housingCase: HousingCaseRow | null; forms: HousingFormRow[]; marks: Record<string, 'done' | 'missing' | 'na'>; limits: LimitArea[]; limitsFromDatabase: boolean }
> {
  const caseQuery = await supabase
    .from('vs_housing_cases')
    .select('id, assistance_type, county, status, started_on, landlord_name, landlord_phone, landlord_address, unit_address, unit_city, unit_state, unit_zip, bedrooms, contract_rent')
    .eq('participant_id', participantId)
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (caseQuery.error) {
    if (housingSchemaMissing(caseQuery.error.message)) return { available: false }
    return { available: true, housingCase: null, forms: [], marks: {}, limits: LIMITS_2026, limitsFromDatabase: false }
  }
  const housingCase = (caseQuery.data ?? null) as HousingCaseRow | null
  let forms: HousingFormRow[] = []
  let marks: Record<string, 'done' | 'missing' | 'na'> = {}
  if (housingCase) {
    const formQuery = await supabase
      .from('vs_housing_forms')
      .select('id, case_id, participant_id, form_key, version, status, answers, signed_at, updated_at, supersedes_id')
      .eq('case_id', housingCase.id)
      .order('version', { ascending: false })
    forms = (formQuery.data ?? []) as HousingFormRow[]
    const markQuery = await supabase
      .from('vs_housing_checklist_marks')
      .select('item_key, state')
      .eq('case_id', housingCase.id)
    for (const row of markQuery.data ?? []) {
      const mark = row as { item_key: string; state: 'done' | 'missing' | 'na' }
      marks[mark.item_key] = mark.state
    }
  }
  const limitsQuery = await supabase
    .from('vs_ami_fmr_limits')
    .select('area_key, area_label, median_income, ami_30, ami_50, fmr, source_note, staff_editable')
    .eq('limit_year', 2026)
    .order('area_label')
  const limitsFromDatabase = !limitsQuery.error && (limitsQuery.data?.length ?? 0) > 0
  const limits: LimitArea[] = limitsFromDatabase
    ? (limitsQuery.data ?? []).map((row) => {
        const item = row as {
          area_key: string
          area_label: string
          median_income: number | null
          ami_30: number[]
          ami_50: number[]
          fmr: number[]
          source_note: string | null
          staff_editable: boolean
        }
        return {
          key: item.area_key,
          label: item.area_label,
          median: item.median_income ?? 0,
          ami30: item.ami_30,
          ami50: item.ami_50,
          fmr: item.fmr,
          staffEditable: item.staff_editable,
          note: item.source_note ?? '',
        }
      })
    : LIMITS_2026
  return { available: true, housingCase, forms, marks, limits, limitsFromDatabase }
}

export type FormQueueRow = {
  id: string
  caseId: string
  participantId: string
  participantName: string
  formKey: string
  title: string
  version: number
  status: 'draft' | 'signed'
  filled: number
  required: number
  updatedAt: string
}

export async function loadFormQueue(supabase: SupabaseClient): Promise<
  | { available: false; counts: QueueCounts; rows: FormQueueRow[] }
  | { available: true; counts: QueueCounts; rows: FormQueueRow[] }
> {
  const empty = { draftsInProgress: 0, awaitingSignature: 0 }
  const formQuery = await supabase
    .from('vs_housing_forms')
    .select('id, case_id, participant_id, form_key, version, status, updated_at')
    .order('updated_at', { ascending: false })
  if (formQuery.error) {
    if (housingSchemaMissing(formQuery.error.message)) return { available: false, counts: empty, rows: [] }
    return { available: true, counts: empty, rows: [] }
  }
  const raw = (formQuery.data ?? []) as {
    id: string
    case_id: string
    participant_id: string
    form_key: string
    version: number
    status: 'draft' | 'signed'
    updated_at: string
  }[]
  const latest = latestByCaseAndForm(raw.map((row) => ({
    ...row,
    caseId: row.case_id,
    formKey: row.form_key,
  })))
  const ids = latest.map((row) => row.id)
  const participantIds = [...new Set(latest.map((row) => row.participant_id))]
  const [signatureQuery, peopleQuery] = await Promise.all([
    ids.length
      ? supabase.from('vs_housing_signatures').select('form_id, slot').in('form_id', ids)
      : Promise.resolve({ data: [] as { form_id: string; slot: string }[] }),
    participantIds.length
      ? supabase.from('participants').select('id, first_name, last_name, preferred_name').in('id', participantIds)
      : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string; preferred_name: string | null }[] }),
  ])
  const filledByForm = new Map<string, number>()
  for (const signature of signatureQuery.data ?? []) {
    const row = signature as { form_id: string }
    filledByForm.set(row.form_id, (filledByForm.get(row.form_id) ?? 0) + 1)
  }
  const names = new Map<string, string>()
  for (const person of peopleQuery.data ?? []) {
    const row = person as { id: string; first_name: string; last_name: string; preferred_name: string | null }
    names.set(row.id, `${row.preferred_name?.trim() || row.first_name} ${row.last_name}`.trim())
  }
  const rows: FormQueueRow[] = latest.map((row) => {
    const definition = formByKey(row.form_key)
    return {
      id: row.id,
      caseId: row.case_id,
      participantId: row.participant_id,
      participantName: names.get(row.participant_id) ?? 'Client',
      formKey: row.form_key,
      title: definition?.title ?? row.form_key,
      version: row.version,
      status: row.status,
      filled: filledByForm.get(row.id) ?? 0,
      required: definition ? requiredSignatureSlots(definition).length : 1,
      updatedAt: row.updated_at,
    }
  })
  rows.sort((a, b) => {
    const rank = (status: string, filled: number) => (status === 'signed' ? 2 : filled > 0 ? 0 : 1)
    return rank(a.status, a.filled) - rank(b.status, b.filled) || b.updatedAt.localeCompare(a.updatedAt)
  })
  return {
    available: true,
    counts: queueCounts(rows.map((row) => ({ status: row.status, filled: row.filled, required: row.required }))),
    rows,
  }
}

export function latestForms(forms: HousingFormRow[]): HousingFormRow[] {
  const seen = new Set<string>()
  const latest: HousingFormRow[] = []
  for (const form of forms) {
    if (seen.has(form.form_key)) continue
    seen.add(form.form_key)
    latest.push(form)
  }
  return latest
}
