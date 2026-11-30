// VIZIONZ SANKOFA · staff email when a public form is saved
//
// Used by Get Help (/get-help, including program applications) and the
// website contact form (/api/lead, kind 'contact'). The saved
// intake_requests row is the real record; this email is a heads-up for
// staff and never decides whether the visitor sees success.
//
// Recipients and sender come only from server env. Nothing a visitor
// sends can change who gets the email.
//
// Logs never include the visitor's name, email, phone or message.

export const DEFAULT_INTAKE_SENDER = 'Vizionz Sankofa <hello@yakini.digital>'

// The staff queue link uses the www host. The bare myvizionz.org host does
// not have a valid certificate yet, so links to it show a browser warning.
export const STAFF_APP_URL = 'https://www.myvizionz.org'

export const REQUEST_TYPE_LABELS: Record<string, string> = {
  food_assistance: 'Food assistance',
  family_support: 'Family support',
  refugee_immigrant_services: 'Refugee & immigrant services',
  education: 'Education support',
  housing: 'Housing',
  other: 'Other',
}

export type IntakeSource = 'get_help' | 'contact'

export type IntakeEmailInput = {
  source: IntakeSource
  intakeId: string
  full_name: string
  email: string
  phone: string | null
  request_type: string
  details: string | null
}

export type NotifyEnv = {
  RESEND_API_KEY?: string
  INTAKE_NOTIFICATION_EMAILS?: string
  INTAKE_NOTIFICATION_FROM?: string
}

export type NotifyResult =
  | { sent: true; providerId: string | null; recipientCount: number }
  | { sent: false; reason: string }

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) =>
  Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

const EMAIL = /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/

export function intakeRecipients(env: NotifyEnv): string[] {
  return (env.INTAKE_NOTIFICATION_EMAILS ?? '')
    .split(/[,;\n]/)
    .map((value) => value.trim())
    .filter((value) => EMAIL.test(value))
}

export function intakeSender(env: NotifyEnv): string {
  const from = env.INTAKE_NOTIFICATION_FROM?.trim()
  return from ? from : DEFAULT_INTAKE_SENDER
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/** Subject lines cannot carry line breaks. */
function oneLine(value: string, max = 120): string {
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, max)
}

export function buildIntakeEmail(input: IntakeEmailInput): { subject: string; html: string; text: string } {
  const requestType = REQUEST_TYPE_LABELS[input.request_type] ?? input.request_type
  const adminUrl = `${STAFF_APP_URL}/admin/intakes`
  const heading = input.source === 'contact' ? 'New Website Message' : 'New Intake Request'
  const subject = input.source === 'contact'
    ? `New website message — ${oneLine(input.full_name)} (${requestType})`
    : `New intake — ${oneLine(input.full_name)} (${requestType})`

  const row = (label: string, value: string) => `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid rgba(10,10,10,0.08); font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(10,10,10,0.55); width: 40%;">${label}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid rgba(10,10,10,0.08); font-size: 14px; color: #0A0A0A;">${value}</td>
      </tr>`

  const html = `
<!DOCTYPE html>
<html>
<body style="margin: 0; padding: 0; background: #FAFAF8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0A0A0A;">
  <div style="max-width: 560px; margin: 0 auto; padding: 32px 24px;">
    <div style="height: 3px; background: linear-gradient(90deg, #CE1126 0%, #CE1126 33.33%, #0A0A0A 33.33%, #0A0A0A 66.66%, #007A33 66.66%, #007A33 100%); margin-bottom: 24px;"></div>
    <div style="font-size: 11px; font-weight: 600; letter-spacing: 0.18em; text-transform: uppercase; color: #CE1126; margin-bottom: 8px; font-family: monospace;">${heading}</div>
    <h1 style="font-size: 22px; font-weight: 600; color: #0A0A0A; margin: 0 0 20px 0; font-family: Georgia, serif;">${escapeHtml(input.full_name)} reached out</h1>
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
      ${row('Looking for', escapeHtml(requestType))}
      ${row('Email', `<a href="mailto:${escapeHtml(input.email)}" style="color: #0A2548; text-decoration: none;">${escapeHtml(input.email)}</a>`)}
      ${input.phone ? row('Phone', `<a href="tel:${escapeHtml(input.phone)}" style="color: #0A2548; text-decoration: none;">${escapeHtml(input.phone)}</a>`) : ''}
    </table>
    ${input.details ? `
    <div style="margin-bottom: 24px;">
      <div style="font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(10,10,10,0.55); margin-bottom: 8px;">What they shared</div>
      <div style="padding: 14px 16px; background: rgba(10,10,10,0.02); border-left: 3px solid rgba(10,10,10,0.15); font-size: 14px; line-height: 1.6; color: #0A0A0A; white-space: pre-wrap;">${escapeHtml(input.details)}</div>
    </div>` : ''}
    <a href="${adminUrl}" style="display: inline-block; padding: 14px 28px; font-size: 13px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #FFFFFF; background: #0A2548; border-radius: 2px; text-decoration: none;">Open admin queue</a>
    <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid rgba(10,10,10,0.08); font-size: 11px; line-height: 1.5; color: rgba(10,10,10,0.5); font-family: monospace;">
      Intake ID: ${escapeHtml(input.intakeId)}<br>
      Vizionz Sankofa Operations · Built by Yakini Digital
    </div>
  </div>
</body>
</html>`.trim()

  const text = [
    input.source === 'contact'
      ? `New website message from ${input.full_name}`
      : `New intake request from ${input.full_name}`,
    '',
    `Looking for: ${requestType}`,
    `Email: ${input.email}`,
    input.phone ? `Phone: ${input.phone}` : null,
    '',
    input.details ? `What they shared:\n${input.details}\n` : null,
    `Open admin queue: ${adminUrl}`,
    '',
    `Intake ID: ${input.intakeId}`,
  ].filter((line) => line !== null).join('\n')

  return { subject, html, text }
}

/**
 * Sends the staff email. Never throws: the row is already saved, so a
 * failed email is logged (without personal details) and reported back.
 */
export async function sendIntakeNotification(
  input: IntakeEmailInput,
  env: NotifyEnv = process.env as NotifyEnv,
  fetcher: FetchLike = fetch as unknown as FetchLike,
): Promise<NotifyResult> {
  const fail = (reason: string): NotifyResult => {
    console.error('[intake-email] not sent', { intakeId: input.intakeId, source: input.source, reason })
    return { sent: false, reason }
  }

  const apiKey = env.RESEND_API_KEY?.trim()
  if (!apiKey) return fail('RESEND_API_KEY is not set')
  const recipients = intakeRecipients(env)
  if (recipients.length === 0) return fail('INTAKE_NOTIFICATION_EMAILS has no valid address')

  const { subject, html, text } = buildIntakeEmail(input)
  const replyTo = EMAIL.test(input.email) ? input.email : undefined

  try {
    const response = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        // A repeat click on the same intake does not send a second email.
        'Idempotency-Key': `vs-intake-${input.intakeId}`,
      },
      body: JSON.stringify({
        from: intakeSender(env),
        to: recipients,
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        html,
        text,
        tags: [{ name: 'source', value: input.source }],
      }),
    })
    const body = await response.json().catch(() => null) as { id?: unknown; name?: unknown } | null
    if (!response.ok) {
      const name = body && typeof body.name === 'string' ? body.name : 'unknown_error'
      return fail(`email provider returned ${response.status} (${name})`)
    }
    const providerId = body && typeof body.id === 'string' ? body.id : null
    console.info('[intake-email] sent', { intakeId: input.intakeId, source: input.source, providerId, recipientCount: recipients.length })
    return { sent: true, providerId, recipientCount: recipients.length }
  } catch (err) {
    return fail(`request failed (${err instanceof Error ? err.name : 'unknown'})`)
  }
}
