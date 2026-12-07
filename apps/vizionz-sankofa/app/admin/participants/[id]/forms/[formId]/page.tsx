import { notFound } from 'next/navigation'
import { requireOperatorOrEmployee, getAccessRole } from '@/lib/supabase/auth'
import { createClient } from '@/lib/supabase/server'
import { canReadRestricted } from '@/lib/housing-forms/access'
import { loadHousingCase } from '@/lib/housing-forms/load'
import { formByKey } from '@/lib/housing-forms/registry'
import { FormEditor } from '@/components/admin/housing/FormEditor'
import { LIMITS_2026 } from '@/lib/housing-forms/limits'

export const dynamic = 'force-dynamic'

export default async function HousingFormPage({ params }: { params: Promise<{ id: string; formId: string }> }) {
  const { id, formId } = await params
  const user = await requireOperatorOrEmployee()
  const supabase = await createClient()
  const { data: form, error } = await supabase
    .from('vs_housing_forms')
    .select('id, case_id, participant_id, form_key, version, status, answers, signed_at')
    .eq('id', formId)
    .maybeSingle()
  if (error || !form || form.participant_id !== id) notFound()
  const definition = formByKey(form.form_key)
  if (!definition) notFound()

  await supabase.rpc('vs_log_event', {
    p_action: 'view',
    p_table_name: 'vs_housing_forms',
    p_record_id: formId,
    p_details: { form_key: form.form_key },
  })

  const { data: canWrite } = await supabase.rpc('vs_can_write_participant', { p_participant_id: id })
  const role = getAccessRole(user)
  const restrictedAllowed = canReadRestricted(role, canWrite === true)
  let restricted: Record<string, unknown> = {}
  if (restrictedAllowed) {
    const { data } = await supabase.rpc('vs_housing_read_restricted', { p_form_id: formId })
    if (data && typeof data === 'object') restricted = data as Record<string, unknown>
  }
  const { data: signatures } = await supabase
    .from('vs_housing_signatures')
    .select('slot, typed_name, signed_at')
    .eq('form_id', formId)
  const housing = await loadHousingCase(supabase, id)
  const limits = housing.available ? housing.limits : LIMITS_2026

  return (
    <FormEditor
      participantId={id}
      caseId={form.case_id}
      formId={form.id}
      definition={definition}
      initialAnswers={(form.answers ?? {}) as Record<string, unknown>}
      initialRestricted={restricted}
      status={form.status}
      version={form.version}
      signatures={(signatures ?? []) as { slot: string; typed_name: string; signed_at: string }[]}
      canWrite={canWrite === true}
      canRestricted={restrictedAllowed}
      limits={limits}
      limitsFromDatabase={housing.available && housing.limitsFromDatabase}
    />
  )
}
