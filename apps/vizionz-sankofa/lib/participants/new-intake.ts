// VIZIONZ SANKOFA · staff "New client intake"
// Pure rules shared by the intake screen and its server action: who may start
// an intake, what the first screen must contain, and how a possible duplicate
// is judged on name + date of birth.

import type { VsAccessRole } from '@/lib/supabase/auth'

export const REFERRAL_SOURCES = [
  'self', 'walk_in', 'family', 'community_org', 'social_services', 'refugee_agency', 'acs',
  'court', 'parole_probation', 'school', 'other_program', 'event', 'social_media', 'hmis', 'other',
] as const
export type IntakeReferralSource = (typeof REFERRAL_SOURCES)[number]

export const COUNTIES = ['bernalillo', 'lea', 'other'] as const
export type IntakeCounty = (typeof COUNTIES)[number]

export const ASSISTANCE_TYPES = ['homeless_prevention', 'rapid_rehousing'] as const
export type IntakeAssistance = (typeof ASSISTANCE_TYPES)[number]

/** Where to go after the client is saved. */
export type NextStep =
  | { kind: 'application' }
  | { kind: 'housing_forms' }
  | { kind: 'record' }

export type NewIntakeInput = {
  first_name: string
  last_name: string
  preferred_name: string
  date_of_birth: string
  phone_primary: string
  email: string
  address_line1: string
  city: string
  state: string
  zip: string
  household_size: string
  service_county: string
  referral_source: string
  intake_notes: string
  case_manager_id: string
  housing_assistance: string
  next_step: NextStep['kind']
  confirm_duplicate: boolean
}

export type CleanIntake = {
  first_name: string
  last_name: string
  preferred_name: string | null
  date_of_birth: string | null
  phone_primary: string | null
  email: string | null
  address_line1: string | null
  city: string | null
  state: string | null
  zip: string | null
  household_size: number | null
  service_county: IntakeCounty | null
  referral_source: IntakeReferralSource
  intake_notes: string | null
  case_manager_id: string | null
  housing_assistance: IntakeAssistance | null
  next_step: NextStep['kind']
  confirm_duplicate: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Executives, operators and case managers can start an intake. Leadership is read-only. */
export function canStartIntake(role: VsAccessRole | null): boolean {
  return role === 'executive' || role === 'operator' || role === 'case_manager'
}

/** Only executives and operators promote a client to Kamili (same rule as Get Help requests). */
export function canPromoteToKamili(role: VsAccessRole | null): boolean {
  return role === 'executive' || role === 'operator'
}

export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

function clean(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

export function validateNewIntake(
  input: NewIntakeInput,
  today: string,
): { ok: true; value: CleanIntake } | { ok: false; error: string } {
  const first = input.first_name.trim().replace(/\s+/g, ' ')
  const last = input.last_name.trim().replace(/\s+/g, ' ')
  if (!first || !last) return { ok: false, error: 'First name and last name are required. Nothing was saved.' }

  const dob = clean(input.date_of_birth)
  if (dob) {
    if (!isIsoDate(dob)) return { ok: false, error: 'Date of birth is not a real date. Nothing was saved.' }
    if (dob > today) return { ok: false, error: 'Date of birth cannot be in the future. Nothing was saved.' }
    if (Number(dob.slice(0, 4)) < 1900) return { ok: false, error: 'Date of birth is before 1900. Nothing was saved.' }
  }

  const email = clean(input.email)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'That email address does not look right. Nothing was saved.' }
  }

  let household: number | null = null
  const householdRaw = clean(input.household_size)
  if (householdRaw) {
    household = Number(householdRaw)
    if (!Number.isInteger(household) || household < 1 || household > 30) {
      return { ok: false, error: 'Household size must be a whole number from 1 to 30. Nothing was saved.' }
    }
  }

  const county = clean(input.service_county)
  if (county && !(COUNTIES as readonly string[]).includes(county)) {
    return { ok: false, error: 'Choose a county from the list. Nothing was saved.' }
  }

  const referral = clean(input.referral_source) ?? 'walk_in'
  if (!(REFERRAL_SOURCES as readonly string[]).includes(referral)) {
    return { ok: false, error: 'Choose how the client was referred from the list. Nothing was saved.' }
  }

  const manager = clean(input.case_manager_id)
  if (manager && !UUID.test(manager)) return { ok: false, error: 'Choose a case manager from the list. Nothing was saved.' }

  const assistance = clean(input.housing_assistance)
  if (assistance && !(ASSISTANCE_TYPES as readonly string[]).includes(assistance)) {
    return { ok: false, error: 'Choose homeless prevention or rapid rehousing. Nothing was saved.' }
  }

  const next = input.next_step
  if (next !== 'application' && next !== 'housing_forms' && next !== 'record') {
    return { ok: false, error: 'Choose where to go after saving. Nothing was saved.' }
  }
  if (next === 'application' && !assistance) {
    return { ok: false, error: 'To open the RR-HP Application, choose homeless prevention or rapid rehousing. Nothing was saved.' }
  }
  if (next === 'application' && !county) {
    return { ok: false, error: 'To open the RR-HP Application, choose the county. Nothing was saved.' }
  }

  return {
    ok: true,
    value: {
      first_name: first,
      last_name: last,
      preferred_name: clean(input.preferred_name),
      date_of_birth: dob,
      phone_primary: clean(input.phone_primary),
      email,
      address_line1: clean(input.address_line1),
      city: clean(input.city),
      state: clean(input.state) ?? 'NM',
      zip: clean(input.zip),
      household_size: household,
      service_county: (county as IntakeCounty | null) ?? null,
      referral_source: referral as IntakeReferralSource,
      intake_notes: clean(input.intake_notes),
      case_manager_id: manager,
      housing_assistance: (assistance as IntakeAssistance | null) ?? null,
      next_step: next,
      confirm_duplicate: input.confirm_duplicate === true,
    },
  }
}

// ─── Duplicate check ─────────────────────────────────────────────────

export type DuplicateCandidate = {
  id: string
  first_name: string
  last_name: string
  intake_date: string | null
  status: string | null
  /** Full date of birth when the signed-in role may reveal it, otherwise null. */
  dob: string | null
  /** Birth year stored unencrypted on the protected record, when known. */
  dob_year: number | null
}

export type DuplicateMatch = {
  id: string
  name: string
  intake_date: string | null
  status: string | null
  strength: 'same_name_and_dob' | 'same_name_and_birth_year' | 'same_name'
  reason: string
}

/**
 * Same first + last name is always flagged. When both dates of birth are known
 * and differ, the person is not flagged (different people can share a name).
 */
export function findDuplicates(
  draft: { first_name: string; last_name: string; date_of_birth: string | null },
  candidates: DuplicateCandidate[],
): DuplicateMatch[] {
  const first = normalizeName(draft.first_name)
  const last = normalizeName(draft.last_name)
  if (!first || !last) return []
  const draftDob = draft.date_of_birth && isIsoDate(draft.date_of_birth) ? draft.date_of_birth : null
  const draftYear = draftDob ? Number(draftDob.slice(0, 4)) : null

  const matches: DuplicateMatch[] = []
  for (const candidate of candidates) {
    if (normalizeName(candidate.first_name) !== first || normalizeName(candidate.last_name) !== last) continue
    const base = {
      id: candidate.id,
      name: `${candidate.first_name} ${candidate.last_name}`.trim(),
      intake_date: candidate.intake_date,
      status: candidate.status,
    }
    if (draftDob && candidate.dob && isIsoDate(candidate.dob.slice(0, 10))) {
      if (candidate.dob.slice(0, 10) === draftDob) {
        matches.push({ ...base, strength: 'same_name_and_dob', reason: 'Same name and same date of birth' })
      }
      continue
    }
    const year = candidate.dob ? Number(candidate.dob.slice(0, 4)) : candidate.dob_year
    if (draftYear && year) {
      if (year === draftYear) {
        matches.push({ ...base, strength: 'same_name_and_birth_year', reason: `Same name and born in ${year}` })
      }
      continue
    }
    matches.push({ ...base, strength: 'same_name', reason: 'Same name (date of birth not on file to compare)' })
  }
  const order = { same_name_and_dob: 0, same_name_and_birth_year: 1, same_name: 2 }
  return matches.sort((a, b) => order[a.strength] - order[b.strength])
}
