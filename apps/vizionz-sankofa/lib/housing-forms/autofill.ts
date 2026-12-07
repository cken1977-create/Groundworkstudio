// Prefill a form from the client record, the housing case, and earlier forms.
// Date of birth is used only to compute an age. It is never copied into answers.
// Social Security numbers are never copied.

import { stripSensitive } from './access'
import { HOUSING_AGENCY } from './agency'

export type ClientFile = {
  firstName: string
  lastName: string
  preferredName?: string | null
  phone?: string | null
  email?: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
  county?: string | null
  householdSize?: number | null
  dateOfBirth?: string | null
  members?: { name: string; relationship?: string | null; dateOfBirth?: string | null }[]
  caseManagerName?: string | null
  staffName?: string | null
}

export type HousingCaseFile = {
  assistanceType?: 'rapid_rehousing' | 'homeless_prevention' | null
  county?: string | null
  landlordName?: string | null
  landlordPhone?: string | null
  landlordAddress?: string | null
  unitAddress?: string | null
  unitCity?: string | null
  unitState?: string | null
  unitZip?: string | null
  bedrooms?: number | null
  contractRent?: number | null
  startedOn?: string | null
}

export type PriorForm = {
  formKey: string
  answers: Record<string, unknown>
  restricted?: Record<string, unknown>
  signedAt?: string | null
  updatedAt?: string | null
}

const COUNTY_LABEL: Record<string, string> = {
  bernalillo: 'Bernalillo',
  lea: 'Lea',
  other: 'Other',
}

export function ageOn(dateOfBirth: string | null | undefined, asOf: string): number | null {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}/.test(dateOfBirth)) return null
  const [y, m, d] = dateOfBirth.slice(0, 10).split('-').map(Number)
  const [ay, am, ad] = asOf.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d || !ay || !am || !ad) return null
  let age = ay - y
  if (am < m || (am === m && ad < d)) age -= 1
  return age >= 0 && age < 130 ? age : null
}

export function personName(client: ClientFile): string {
  const legal = [client.firstName, client.lastName].filter(Boolean).join(' ').trim()
  return legal
}

export function countyLabel(county: string | null | undefined): string {
  if (!county) return ''
  return COUNTY_LABEL[county] ?? county
}

export function streetAddress(client: ClientFile): string {
  return [client.addressLine1, client.addressLine2].filter((part) => part && part.trim()).join(', ')
}

export function cityStateZip(client: Pick<ClientFile, 'city' | 'state' | 'zip'>): string {
  const cityState = [client.city, client.state].filter(Boolean).join(', ')
  return [cityState, client.zip].filter(Boolean).join(' ')
}

export function fullAddress(client: ClientFile): string {
  return [streetAddress(client), cityStateZip(client)].filter(Boolean).join(', ')
}

function present(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  return true
}

function ranked(priors: PriorForm[]): PriorForm[] {
  return [...priors].sort((a, b) => {
    const aKey = a.signedAt || a.updatedAt || ''
    const bKey = b.signedAt || b.updatedAt || ''
    return bKey.localeCompare(aKey)
  })
}

function carried(priors: PriorForm[], key: string): unknown {
  for (const prior of ranked(priors)) {
    if (present(prior.answers[key])) return prior.answers[key]
  }
  return undefined
}

function carriedRestricted(priors: PriorForm[], key: string): unknown {
  for (const prior of ranked(priors)) {
    if (present(prior.restricted?.[key])) return prior.restricted?.[key]
  }
  return undefined
}

function members(client: ClientFile, asOf: string): { name: string; age: string; relationship: string }[] {
  const headAge = ageOn(client.dateOfBirth, asOf)
  const rows = [
    {
      name: personName(client),
      age: headAge === null ? '' : String(headAge),
      relationship: 'Head of household',
    },
  ]
  for (const member of client.members ?? []) {
    const age = ageOn(member.dateOfBirth, asOf)
    rows.push({
      name: member.name,
      age: age === null ? '' : String(age),
      relationship: member.relationship ?? '',
    })
  }
  return rows
}

export function casePatchFromAnswers(answers: Record<string, unknown>): Partial<HousingCaseFile> {
  const patch: Partial<HousingCaseFile> = {}
  const text = (key: keyof HousingCaseFile, answerKey: string) => {
    const value = answers[answerKey]
    if (typeof value === 'string' && value.trim()) (patch as Record<string, unknown>)[key] = value.trim()
  }
  text('landlordName', 'landlord_name')
  text('landlordPhone', 'landlord_phone')
  text('landlordAddress', 'landlord_address')
  text('unitAddress', 'unit_address')
  text('unitCity', 'unit_city')
  text('unitState', 'unit_state')
  text('unitZip', 'unit_zip')
  if (typeof answers.bedrooms === 'number' && Number.isFinite(answers.bedrooms)) patch.bedrooms = answers.bedrooms
  if (typeof answers.contract_rent === 'number' && Number.isFinite(answers.contract_rent)) {
    patch.contractRent = answers.contract_rent
  }
  if (answers.county === 'bernalillo' || answers.county === 'lea' || answers.county === 'other') {
    patch.county = answers.county
  }
  return patch
}

export function autofill(
  formKey: string,
  client: ClientFile,
  housing: HousingCaseFile,
  priors: PriorForm[],
  asOf: string,
): { answers: Record<string, unknown>; restricted: Record<string, unknown> } {
  const name = personName(client)
  const county = countyLabel(housing.county || client.county)
  const address = fullAddress(client)
  const priorMembers = carried(priors, 'members')
  const priorIncome = carried(priors, 'income_lines')
  const unit = [housing.unitAddress, [housing.unitCity, housing.unitState].filter(Boolean).join(', '), housing.unitZip]
    .filter(Boolean)
    .join(' ')
  const answers: Record<string, unknown> = {
    head_name: (carried(priors, 'head_name') as string) || name,
    phone: (carried(priors, 'phone') as string) || client.phone || '',
    email: (carried(priors, 'email') as string) || client.email || '',
    address: (carried(priors, 'address') as string) || address,
    county,
    household_size:
      carried(priors, 'household_size') ??
      client.householdSize ??
      (client.members ? client.members.length + 1 : ''),
    members: priorMembers ?? members(client, asOf),
    income_lines: priorIncome ?? [],
    staff_name: client.staffName || client.caseManagerName || '',
    case_manager_name: client.caseManagerName || client.staffName || '',
    assistance_type: housing.assistanceType ?? '',
    landlord_name: (carried(priors, 'landlord_name') as string) || housing.landlordName || '',
    landlord_phone: (carried(priors, 'landlord_phone') as string) || housing.landlordPhone || '',
    landlord_address: (carried(priors, 'landlord_address') as string) || housing.landlordAddress || '',
    unit_address: (carried(priors, 'unit_address') as string) || housing.unitAddress || '',
    unit_city: (carried(priors, 'unit_city') as string) || housing.unitCity || '',
    unit_state: (carried(priors, 'unit_state') as string) || housing.unitState || '',
    unit_zip: (carried(priors, 'unit_zip') as string) || housing.unitZip || '',
    bedrooms: carried(priors, 'bedrooms') ?? housing.bedrooms ?? '',
    contract_rent: carried(priors, 'contract_rent') ?? housing.contractRent ?? '',
  }

  if (formKey === 'rental_assistance_agreement') {
    answers.payee_name = answers.landlord_name
    answers.payee_phone = answers.landlord_phone
    answers.payee_address = answers.landlord_address
    answers.tenant_names = name
    answers.tenant_phone = answers.phone
    answers.tenant_address = answers.unit_address || answers.address
    answers.agency_name = HOUSING_AGENCY.name
    answers.agency_address = HOUSING_AGENCY.address
    answers.agency_city_state_zip = HOUSING_AGENCY.cityStateZip
    answers.agency_phone = HOUSING_AGENCY.phone
    answers.agency_contact = answers.staff_name
    answers.rent_this_month = answers.contract_rent
  }

  if (formKey === 'income_rent_calculator') {
    answers.client_name = name
    answers.county_key = housing.county || client.county || ''
    answers.household_size = answers.household_size
    answers.bedrooms = answers.bedrooms
    answers.assistance = housing.assistanceType || 'homeless_prevention'
    answers.standard = 'esg_30'
  }

  if (formKey === 'duplication_of_benefits') {
    answers.client_name = name
    answers.client_address = unit || address
  }

  const restricted: Record<string, unknown> = {}
  for (const key of ['fleeing_dv', 'housing_status_dv', 'self_cert_fleeing_dv']) {
    const value = carriedRestricted(priors, key)
    if (present(value)) restricted[key] = value
  }

  return {
    answers: stripSensitive(answers) as Record<string, unknown>,
    restricted: stripSensitive(restricted) as Record<string, unknown>,
  }
}
