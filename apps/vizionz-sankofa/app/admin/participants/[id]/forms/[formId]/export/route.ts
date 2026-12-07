import { NextResponse } from 'next/server'
import { requireOperatorOrEmployee, getAccessRole } from '@/lib/supabase/auth'
import { createClient } from '@/lib/supabase/server'
import { canReadRestricted, ssnForExport } from '@/lib/housing-forms/access'
import { formByKey } from '@/lib/housing-forms/registry'
import { fillOfficialPdf } from '@/lib/housing-forms/pdf'
import { fillOfficialWorkbook } from '@/lib/housing-forms/workbook'
import { rentCalculation, rentInputFromAnswers } from '@/lib/housing-forms/calculator'
import type { SignatureStamp } from '@/lib/housing-forms/signatures'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: { params: Promise<{ id: string; formId: string }> }) {
  const { id, formId } = await context.params
  const user = await requireOperatorOrEmployee()
  const supabase = await createClient()
  const { data: form } = await supabase
    .from('vs_housing_forms')
    .select('id, participant_id, form_key, answers, status')
    .eq('id', formId)
    .maybeSingle()
  if (!form || form.participant_id !== id) {
    return NextResponse.json({ error: 'That form was not found.' }, { status: 404 })
  }
  const definition = formByKey(form.form_key)
  if (!definition) return NextResponse.json({ error: 'That form was not found.' }, { status: 404 })

  const { data: signatureRows } = await supabase
    .from('vs_housing_signatures')
    .select('slot, typed_name, signature_image, signed_at')
    .eq('form_id', formId)
  const signatures: SignatureStamp[] = (signatureRows ?? []).map((row) => ({
    slot: row.slot,
    typedName: row.typed_name,
    signedAt: row.signed_at,
    image: row.signature_image,
  }))

  let answers = { ...(form.answers as Record<string, unknown>) }
  const role = getAccessRole(user)
  const { data: canWrite } = await supabase.rpc('vs_can_write_participant', { p_participant_id: id })
  if (canReadRestricted(role, canWrite === true)) {
    const { data } = await supabase.rpc('vs_housing_read_restricted', { p_form_id: formId })
    if (data && typeof data === 'object') answers = { ...answers, ...(data as Record<string, unknown>) }
  }

  let officialSsn: string | null = null
  if (definition.requiresSsn && (role === 'executive' || role === 'operator')) {
    const { data } = await supabase.rpc('vs_get_sensitive', { p_participant_id: id, p_reveal: true })
    const revealed = data && typeof data === 'object' ? (data as { ssn?: string; masked?: boolean }).ssn : null
    officialSsn = ssnForExport(definition.key, revealed && !(data as { masked?: boolean }).masked ? revealed : null)
  }

  await supabase.rpc('vs_log_event', {
    p_action: 'export',
    p_table_name: 'vs_housing_forms',
    p_record_id: formId,
    p_details: { form_key: definition.key, format: definition.export, ssn_included: Boolean(officialSsn) },
  })

  if (definition.export === 'xlsx') {
    const input = rentInputFromAnswers(answers)
    const result = rentCalculation(input)
    const file = fillOfficialWorkbook(input, result, String(answers.client_name ?? answers.head_name ?? ''), new Date().toISOString().slice(0, 10))
    return new NextResponse(new Uint8Array(file), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="income-rent-calculation.xlsx"',
      },
    })
  }

  if (definition.key === 'client_file_checklist') {
    const { data: marks } = await supabase.from('vs_housing_checklist_marks').select('item_key, state').eq('participant_id', id)
    const markMap: Record<string, string> = {}
    for (const mark of marks ?? []) markMap[mark.item_key] = mark.state
    answers = { ...answers, marks: markMap, staff_name: signatures.find((row) => row.slot === 'staff')?.typedName ?? answers.staff_name }
  }

  const pdf = await fillOfficialPdf(definition.key, answers, signatures, officialSsn)
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${definition.key}.pdf"`,
    },
  })
}
