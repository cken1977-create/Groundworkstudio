// VIZIONZ SANKOFA · LegacylineClient
// Server-side adapter calling Legacyline's POST /participants endpoint.
//
// This is the first cross-organism integration in the BRSA stack.
// VS submits intake → operator promotes → Legacyline creates Subject.
// Substrate of the integrated-stack thesis.
//
// Auth model (Phase S, Oct 2026): Legacyline no longer trusts X-Actor.
// VS authenticates server-to-server with a shared bearer token,
// VIZIONZ_SANKOFA_SERVICE_TOKEN (same value set on legacyline-core).
// Legacyline attributes the call to "service:vizionz-sankofa" and only
// lets this token read participants VS itself created. The token is
// read on the server only; never expose it via NEXT_PUBLIC_*.

const DEFAULT_TIMEOUT_MS = 15000

export type CreateParticipantInput = {
  first_name: string
  last_name: string
  dob: string // ISO 8601 date: YYYY-MM-DD
  email?: string | null
  phone?: string | null
  organization_id?: string | null
}

export type CreateParticipantResponse = {
  participant_id: string
  registry_id: string
  subject_number: string | null
  status: string
  organization_id: string | null
  created_at: string // RFC 3339
}

// Tagged error union — server action discriminates on .kind for UX
export type LegacylineError =
  | { kind: 'config_missing'; message: string }
  | { kind: 'validation'; message: string; field?: string }
  | { kind: 'http_error'; status: number; message: string; body?: string }
  | { kind: 'network'; message: string }
  | { kind: 'timeout'; message: string }
  | { kind: 'unexpected'; message: string }

export class LegacylineClientError extends Error {
  detail: LegacylineError

  constructor(detail: LegacylineError) {
    super(detail.message)
    this.name = 'LegacylineClientError'
    this.detail = detail
  }
}

// ─── Public surface ─────────────────────────────────────────────────

export async function createParticipant(
  input: CreateParticipantInput
): Promise<CreateParticipantResponse> {
  const config = readConfig()

  validateInput(input)

  const body: Record<string, string> = {
    first_name: input.first_name.trim(),
    last_name: input.last_name.trim(),
    dob: input.dob,
  }

  // Only include optional fields when present — Legacyline accepts empty
  // strings but sending only the keys with values keeps payloads honest
  if (input.email && input.email.trim()) body.email = input.email.trim()
  if (input.phone && input.phone.trim()) body.phone = input.phone.trim()
  if (input.organization_id && input.organization_id.trim()) {
    body.organization_id = input.organization_id.trim()
  }

  const url = `${config.apiUrl.replace(/\/$/, '')}/participants`

  const controller = new AbortController()
  const timeoutHandle = setTimeout(
    () => controller.abort(),
    config.timeoutMs
  )

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(config),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new LegacylineClientError({
        kind: 'timeout',
        message: `Kamili did not respond within ${config.timeoutMs}ms`,
      })
    }
    throw new LegacylineClientError({
      kind: 'network',
      message: err instanceof Error ? err.message : 'Network error',
    })
  } finally {
    clearTimeout(timeoutHandle)
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    throw new LegacylineClientError({
      kind: 'http_error',
      status: response.status,
      message: `Kamili returned ${response.status}`,
      body: bodyText.slice(0, 500), // cap for safety
    })
  }

  let parsed: unknown
  try {
    parsed = await response.json()
  } catch {
    throw new LegacylineClientError({
      kind: 'unexpected',
      message: 'Kamili returned non-JSON response',
    })
  }

  return assertParticipantResponse(parsed)
}

// ─── Helpers ────────────────────────────────────────────────────────

type Config = {
  apiUrl: string
  serviceToken: string | null
  timeoutMs: number
}

function authHeader(config: Config): Record<string, string> {
  return config.serviceToken
    ? { Authorization: `Bearer ${config.serviceToken}` }
    : {}
}

function readConfig(): Config {
  const apiUrl = process.env.LEGACYLINE_API_URL
  const serviceToken = process.env.VIZIONZ_SANKOFA_SERVICE_TOKEN?.trim() || null

  if (!apiUrl) {
    throw new LegacylineClientError({
      kind: 'config_missing',
      message: 'The Kamili connection is not set up for this site yet (missing server setting).',
    })
  }

  const timeoutRaw = process.env.LEGACYLINE_TIMEOUT_MS
  const timeoutMs = timeoutRaw ? parseInt(timeoutRaw, 10) : DEFAULT_TIMEOUT_MS

  return {
    apiUrl,
    serviceToken,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0
      ? timeoutMs
      : DEFAULT_TIMEOUT_MS,
  }
}

function validateInput(input: CreateParticipantInput): void {
  if (!input.first_name || input.first_name.trim().length < 1) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'First name is required',
      field: 'first_name',
    })
  }
  if (!input.last_name || input.last_name.trim().length < 1) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'Last name is required',
      field: 'last_name',
    })
  }
  if (!input.dob || input.dob.trim().length < 1) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'Date of birth is required',
      field: 'dob',
    })
  }

  // DOB shape: YYYY-MM-DD (Legacyline accepts this format from form values)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dob.trim())) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'Date of birth must be in YYYY-MM-DD format',
      field: 'dob',
    })
  }

  // Sanity-check the date itself is parseable
  const dobDate = new Date(input.dob.trim() + 'T00:00:00Z')
  if (Number.isNaN(dobDate.getTime())) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'Date of birth is not a valid date',
      field: 'dob',
    })
  }

  // Reject future dates
  if (dobDate.getTime() > Date.now()) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'Date of birth cannot be in the future',
      field: 'dob',
    })
  }

  // Reject absurd past dates (before 1900 — arbitrary but reasonable floor)
  if (dobDate.getUTCFullYear() < 1900) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'Date of birth seems unreasonable (before 1900)',
      field: 'dob',
    })
  }
}

function assertParticipantResponse(
  raw: unknown
): CreateParticipantResponse {
  if (typeof raw !== 'object' || raw === null) {
    throw new LegacylineClientError({
      kind: 'unexpected',
      message: 'Kamili response was not an object',
    })
  }

  const obj = raw as Record<string, unknown>

  const requiredString = (key: string): string => {
    const v = obj[key]
    if (typeof v !== 'string' || v.length === 0) {
      throw new LegacylineClientError({
        kind: 'unexpected',
        message: `Kamili response missing required string field: ${key}`,
      })
    }
    return v
  }

  // Substrate-honest: subject_number is assigned later in Legacyline's
  // participant lifecycle, often null at creation time. Required at
  // creation: participant_id, registry_id, status, created_at.
  return {
    participant_id: requiredString('participant_id'),
    registry_id: requiredString('registry_id'),
    subject_number:
      typeof obj.subject_number === 'string' && obj.subject_number.length > 0
        ? obj.subject_number
        : null,
    status: requiredString('status'),
    organization_id:
      typeof obj.organization_id === 'string' && obj.organization_id.length > 0
        ? obj.organization_id
        : null,
    created_at: requiredString('created_at'),
  }
}

// ─── Convenience: pre-split full_name into first/last ──────────────
// Used by the UI to seed the promotion form. Operator can edit before submit.

export function splitFullNameForPromotion(fullName: string): {
  first_name: string
  last_name: string
} {
  const trimmed = fullName.trim().replace(/\s+/g, ' ')
  const parts = trimmed.split(' ')

  if (parts.length === 0 || parts[0] === '') {
    return { first_name: '', last_name: '' }
  }

  if (parts.length === 1) {
    return { first_name: parts[0], last_name: '' }
  }

  // Default heuristic: first token is first_name, everything else is last_name
  // (handles middle names, hyphenated last names, suffixes by keeping them
  // grouped with the surname rather than dropping them).
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(' '),
  }
}

// ─── getParticipant (Wave 2.4) ───────────────────────────────────────
// Read endpoint for refreshing cached Legacyline status in VS substrate.
// Calls GET /participants/{id} on Legacyline. Returns the full
// Participant struct or throws a typed error.
//
// Substrate-honest: SubjectNumber comes back as a number (int in Go),
// not a string. We normalize to a string in the response shape so the
// VS side doesn't have to think about int-vs-string serialization.

export type ParticipantStatus =
  | 'registered'
  | 'data_collecting'
  | 'under_review'
  | 'evaluated'
  | 'certified'
  | 'revoked'
  | string // accept unknown statuses gracefully — Kamili may add more

export type GetParticipantResponse = {
  id: string
  registry_id: string
  subject_number: number | null
  first_name: string
  last_name: string
  dob: string
  email: string | null
  phone: string | null
  organization_id: string | null
  status: ParticipantStatus
  created_at: string
}

export async function getParticipant(
  participantId: string
): Promise<GetParticipantResponse> {
  if (!participantId || participantId.trim().length === 0) {
    throw new LegacylineClientError({
      kind: 'validation',
      message: 'participant_id is required',
      field: 'participant_id',
    })
  }

  const config = readConfig()
  if (!config.serviceToken) {
    throw new LegacylineClientError({
      kind: 'config_missing',
      message: 'The Kamili connection is missing its access key on this site, so Kamili status cannot be read.',
    })
  }

  const url = `${config.apiUrl.replace(/\/$/, '')}/participants/${encodeURIComponent(participantId)}`

  const controller = new AbortController()
  const timeoutHandle = setTimeout(
    () => controller.abort(),
    config.timeoutMs
  )

  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        ...authHeader(config),
      },
      signal: controller.signal,
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new LegacylineClientError({
        kind: 'timeout',
        message: `Kamili did not respond within ${config.timeoutMs}ms`,
      })
    }
    throw new LegacylineClientError({
      kind: 'network',
      message: err instanceof Error ? err.message : 'Network error',
    })
  } finally {
    clearTimeout(timeoutHandle)
  }

  if (response.status === 404) {
    throw new LegacylineClientError({
      kind: 'http_error',
      status: 404,
      message: `Participant ${participantId} not found in Kamili`,
    })
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    throw new LegacylineClientError({
      kind: 'http_error',
      status: response.status,
      message: `Kamili returned ${response.status}`,
      body: bodyText.slice(0, 500),
    })
  }

  let parsed: unknown
  try {
    parsed = await response.json()
  } catch {
    throw new LegacylineClientError({
      kind: 'unexpected',
      message: 'Kamili returned non-JSON response',
    })
  }

  return assertGetParticipantResponse(parsed)
}

function assertGetParticipantResponse(
  raw: unknown
): GetParticipantResponse {
  if (typeof raw !== 'object' || raw === null) {
    throw new LegacylineClientError({
      kind: 'unexpected',
      message: 'Kamili response was not an object',
    })
  }

  const obj = raw as Record<string, unknown>

  const requiredString = (key: string): string => {
    const v = obj[key]
    if (typeof v !== 'string' || v.length === 0) {
      throw new LegacylineClientError({
        kind: 'unexpected',
        message: `Kamili GET /participants response missing required field: ${key}`,
      })
    }
    return v
  }

  const optionalString = (key: string): string | null => {
    const v = obj[key]
    return typeof v === 'string' && v.length > 0 ? v : null
  }

  // SubjectNumber comes back as a Go int → JSON number; 0 is the default
  // when not yet assigned. Treat 0 as "not yet assigned" → null.
  let subjectNumber: number | null = null
  if (typeof obj.subject_number === 'number' && obj.subject_number > 0) {
    subjectNumber = obj.subject_number
  }

  return {
    id: requiredString('id'),
    registry_id: requiredString('registry_id'),
    subject_number: subjectNumber,
    first_name: requiredString('first_name'),
    last_name: requiredString('last_name'),
    dob: requiredString('dob'),
    email: optionalString('email'),
    phone: optionalString('phone'),
    organization_id: optionalString('organization_id'),
    status: requiredString('status'),
    created_at: requiredString('created_at'),
  }
}

