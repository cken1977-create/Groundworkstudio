// Who may see or change a housing form.
// The database policies repeat these rules. This module is what the app and
// the tests share, so a screen cannot offer an action the role may not take.
//
// Restricted answers (domestic-violence and other VAWA-style facts) are
// visible only to executives and the assigned case manager.

export type HousingRole = 'executive' | 'operator' | 'case_manager' | 'leadership_readonly' | null

export function canReadHousing(role: HousingRole, ownCaseload: boolean): boolean {
  if (role === 'executive' || role === 'operator' || role === 'leadership_readonly') return true
  if (role === 'case_manager') return ownCaseload
  return false
}

export function canWriteHousing(role: HousingRole, ownCaseload: boolean): boolean {
  if (role === 'executive' || role === 'operator') return true
  if (role === 'case_manager') return ownCaseload
  return false
}

export function canReadRestricted(role: HousingRole, ownCaseload: boolean): boolean {
  if (role === 'executive') return true
  if (role === 'case_manager') return ownCaseload
  return false
}

const SENSITIVE_KEY = /^(ssn|social_security|social_security_number|date_of_birth|dob|medicaid|medicaid_id|ssn_for_official_form)$/i

export function stripSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSensitive)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY.test(key)) continue
      out[key] = stripSensitive(child)
    }
    return out
  }
  return value
}

export function splitRestricted(
  answers: Record<string, unknown>,
  restrictedKeys: readonly string[],
): { answers: Record<string, unknown>; restricted: Record<string, unknown> } {
  const restrictedKeySet = new Set(restrictedKeys)
  const open: Record<string, unknown> = {}
  const restricted: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(answers)) {
    if (SENSITIVE_KEY.test(key)) continue
    if (restrictedKeySet.has(key)) restricted[key] = value
    else open[key] = value
  }
  return {
    answers: stripSensitive(open) as Record<string, unknown>,
    restricted: stripSensitive(restricted) as Record<string, unknown>,
  }
}

export function presentAnswers(
  role: HousingRole,
  ownCaseload: boolean,
  answers: Record<string, unknown>,
  restricted: Record<string, unknown>,
): { answers: Record<string, unknown>; restricted: Record<string, unknown> } {
  return {
    answers: stripSensitive(answers) as Record<string, unknown>,
    restricted: canReadRestricted(role, ownCaseload)
      ? (stripSensitive(restricted) as Record<string, unknown>)
      : {},
  }
}

// Full SSN is placed on an export only when the official form has an SSN
// blank and the caller already revealed it through the protected record.
export function ssnForExport(formKey: string, revealedSsn: string | null | undefined): string | null {
  if (formKey !== 'declaration_no_income') return null
  const value = revealedSsn?.trim()
  return value ? value : null
}
