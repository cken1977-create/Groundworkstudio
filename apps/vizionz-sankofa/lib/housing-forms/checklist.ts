// Client file checklist and recertification flags.
//
// Confirmed against the sources staff already use:
// - Client file checklist: prevention not less than every 3 months; rapid
//   rehousing not less than annually.
// - Program manual (August 2023), reevaluation section: the same intervals.
// - Written standards (September 2026): rapid rehousing is re-evaluated at
//   least annually, and before the end of the eleventh full month of rental
//   assistance. The flag uses 11 months so it comes up in time for that rule.
//   Both programs must still show the income limit at reevaluation (below 30%
//   AMI for prevention, at or below 30% AMI for rapid rehousing).

export type AssistanceKind = 'rapid_rehousing' | 'homeless_prevention'

export type ChecklistItem = {
  key: string
  section: string
  label: string
  formKey?: string
  optional?: boolean
  recert?: boolean
  phase2?: boolean
}

export const CHECKLIST_ITEMS: ChecklistItem[] = [
  { key: 'coordinated_intake', section: 'Inside cover', label: 'Screened through coordinated intake (rapid rehousing)' },
  { key: 'no_other_subsidy', section: 'Inside cover', label: 'No other rent or utility subsidy', formKey: 'duplication_of_benefits' },
  { key: 'hmis_duplicate_search', section: 'Inside cover', label: 'HMIS search for duplicate assistance' },
  { key: 'recert_calendar', section: 'Inside cover', label: 'Calendar marked for recertification', recert: true },
  { key: 'application', section: 'Case management', label: 'Application and release of information', formKey: 'rrhp_application' },
  { key: 'identification', section: 'Case management', label: 'Government identification on file' },
  { key: 'housing_plan', section: 'Case management', label: 'Housing assessment and housing plan', formKey: 'housing_stability_plan', recert: true },
  { key: 'monthly_meeting', section: 'Case management', label: 'Case manager met with the household this month' },
  { key: 'mainstream_referrals', section: 'Case management', label: 'Referrals to mainstream resources' },
  { key: 'housing_referrals', section: 'Case management', label: 'Referrals to permanent housing' },
  { key: 'budget', section: 'Case management', label: 'Household budget and goals', formKey: 'housing_stability_plan' },
  { key: 'hmis_intake', section: 'Case management', label: 'HMIS intake form' },
  { key: 'hmis_consent', section: 'Case management', label: 'HMIS consent signed by the client and staff' },
  { key: 'program_rules', section: 'Case management', label: 'Program rules, privacy, termination, and grievance signed' },
  { key: 'case_notes', section: 'Case management', label: 'Case notes in the file' },
  { key: 'eligibility', section: 'Eligibility', label: 'Homelessness or at-risk certification', formKey: 'cert_homeless_rrhp' },
  { key: 'housing_status', section: 'Eligibility', label: 'Self-declaration of housing status', formKey: 'self_declaration_housing' },
  { key: 'self_certification', section: 'Eligibility', label: 'Self-certification, when third-party proof is unavailable', formKey: 'self_certification', optional: true },
  { key: 'income_worksheet', section: 'Income', label: 'Income and rent calculation', formKey: 'income_rent_calculator', recert: true },
  { key: 'income_verification', section: 'Income', label: 'Income verification for adults' },
  { key: 'self_declaration_income', section: 'Income', label: 'Self-declaration of income', formKey: 'self_declaration_income', recert: true },
  { key: 'zero_income', section: 'Income', label: 'Zero income certification, if applicable', formKey: 'zero_income', optional: true },
  { key: 'declaration_no_income', section: 'Income', label: 'Declaration of no income, if applicable', formKey: 'declaration_no_income', optional: true },
  { key: 'assets', section: 'Income', label: 'Bank statements or zero-assets certification', formKey: 'zero_assets', optional: true },
  { key: 'habitability', section: 'Financial assistance', label: 'Habitability inspection', phase2: true },
  { key: 'rent_reasonableness', section: 'Financial assistance', label: 'Rent reasonableness with 3 comparable units', phase2: true },
  { key: 'utility_allowance', section: 'Financial assistance', label: 'Utility allowance from the local housing authority' },
  { key: 'lead_disclosure', section: 'Financial assistance', label: 'Lead disclosure for units built before 1978', phase2: true },
  { key: 'lead_worksheet', section: 'Financial assistance', label: 'Lead screening worksheet', phase2: true },
  { key: 'rental_agreement', section: 'Financial assistance', label: 'Rental assistance agreement', formKey: 'rental_assistance_agreement' },
  { key: 'landlord_notes', section: 'Financial assistance', label: 'Landlord correspondence' },
  { key: 'payments', section: 'Close-out', label: 'Proof of payments to the landlord or utility' },
  { key: 'exit', section: 'Close-out', label: 'Assistance ended and the household exited HMIS', optional: true },
  { key: 'termination', section: 'Close-out', label: 'Termination documentation, if applicable', optional: true },
]

export type ItemMark = 'missing' | 'done' | 'na'
export type ItemView = 'missing' | 'draft' | 'done' | 'na' | 'optional' | 'due' | 'overdue'

export function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate()
  const clamped = Math.min(day, lastDay)
  const next = new Date(Date.UTC(year, month - 1 + months, clamped))
  return next.toISOString().slice(0, 10)
}

export function recertMonths(assistance: AssistanceKind): number {
  return assistance === 'homeless_prevention' ? 3 : 11
}

export function recertRule(assistance: AssistanceKind): string {
  if (assistance === 'homeless_prevention') {
    return 'Homeless prevention is due at least every 3 months. The manual, the written standards, and the client file checklist all use that interval, and income must be below 30% of area median income.'
  }
  return 'Rapid rehousing is due at least yearly. The September 2026 written standards say to finish the re-evaluation before the end of the eleventh full month of rental assistance, so this flag comes up at 11 months. Income must be at or below 30% of area median income.'
}

export type RecertFlag = {
  state: 'unset' | 'ok' | 'due' | 'overdue'
  dueOn: string | null
  anchor: string | null
  label: string
}

export function recertFlag(input: {
  assistance: AssistanceKind | null
  startedOn: string | null
  signedOn: string[]
  asOf: string
}): RecertFlag {
  if (!input.assistance) {
    return { state: 'unset', dueOn: null, anchor: null, label: 'Choose rapid rehousing or homeless prevention to track recertification.' }
  }
  const anchor = [...input.signedOn].filter(Boolean).sort().at(-1) || input.startedOn
  if (!anchor) {
    return { state: 'unset', dueOn: null, anchor: null, label: recertRule(input.assistance) }
  }
  const dueOn = addMonths(anchor.slice(0, 10), recertMonths(input.assistance))
  const asOf = input.asOf.slice(0, 10)
  const warning = addMonths(dueOn, -1)
  const state = asOf > dueOn ? 'overdue' : asOf >= warning ? 'due' : 'ok'
  return {
    state,
    dueOn,
    anchor: anchor.slice(0, 10),
    label: `${recertRule(input.assistance)} Due ${dueOn}.`,
  }
}

export function checklistView(input: {
  marks: Record<string, ItemMark>
  forms: Record<string, 'missing' | 'draft' | 'signed'>
  recert: RecertFlag
}): { item: ChecklistItem; state: ItemView }[] {
  return CHECKLIST_ITEMS.map((item) => {
    const mark = input.marks[item.key]
    if (mark === 'na') return { item, state: 'na' }
    const formState = item.formKey ? input.forms[item.formKey] ?? 'missing' : 'missing'
    if (item.formKey && formState === 'signed') {
      if (item.recert && (input.recert.state === 'overdue' || input.recert.state === 'due')) {
        return { item, state: input.recert.state }
      }
      return { item, state: 'done' }
    }
    if (item.formKey && formState === 'draft') return { item, state: 'draft' }
    if (mark === 'done') return { item, state: 'done' }
    if (item.recert && input.recert.state === 'overdue') return { item, state: 'overdue' }
    if (item.recert && input.recert.state === 'due') return { item, state: 'due' }
    if (item.optional && formState === 'missing') return { item, state: 'optional' }
    return { item, state: 'missing' }
  })
}
