import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_INTAKE_SENDER, STAFF_APP_URL, buildIntakeEmail, intakeRecipients, intakeSender, sendIntakeNotification,
  type IntakeEmailInput,
} from '../intake-email'
import { saveWebsiteMessage, savedMessage } from '../../contact/public-message'

const here = dirname(fileURLToPath(import.meta.url))
const actionsSource = readFileSync(join(here, '../../../app/get-help/actions.ts'), 'utf8')
const routeSource = readFileSync(join(here, '../../../app/api/lead/route.ts'), 'utf8')

const sample: IntakeEmailInput = {
  source: 'get_help',
  intakeId: '00000000-0000-0000-0000-00000000f001',
  full_name: 'Test Person <b>',
  email: 'test.person@example.test',
  phone: '505-555-0100',
  request_type: 'housing',
  details: 'Fake test details & <script>alert(1)</script>',
}

type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> }

function fakeFetch(status = 200, reply: unknown = { id: 'email_fake_1' }) {
  const calls: Call[] = []
  const fetcher = async (url: string, init: { method: string; headers: Record<string, string>; body: string }) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) })
    return { ok: status >= 200 && status < 300, status, json: async () => reply }
  }
  return { calls, fetcher }
}

const env = { RESEND_API_KEY: 'fake-key-for-tests', INTAKE_NOTIFICATION_EMAILS: 'staff.one@example.test, staff.two@example.test' }

test('recipients come only from server env, and junk entries are dropped', () => {
  assert.deepEqual(intakeRecipients({ INTAKE_NOTIFICATION_EMAILS: ' a@example.test ;b@example.test,\nnot-an-email, ' }), ['a@example.test', 'b@example.test'])
  assert.deepEqual(intakeRecipients({}), [])
})

test('sender defaults to the verified address and can be changed by env', () => {
  assert.equal(intakeSender({}), DEFAULT_INTAKE_SENDER)
  assert.equal(intakeSender({ INTAKE_NOTIFICATION_FROM: 'Vizionz Sankofa <intake@myvizionz.org>' }), 'Vizionz Sankofa <intake@myvizionz.org>')
})

test('a Get Help email goes to every staff address, replies to the visitor, and escapes their words', async () => {
  const { calls, fetcher } = fakeFetch()
  const result = await sendIntakeNotification(sample, env, fetcher)
  assert.deepEqual(result, { sent: true, providerId: 'email_fake_1', recipientCount: 2 })
  assert.equal(calls.length, 1)
  const call = calls[0]
  assert.equal(call.url, 'https://api.resend.com/emails')
  assert.deepEqual(call.body.to, ['staff.one@example.test', 'staff.two@example.test'])
  assert.equal(call.body.reply_to, 'test.person@example.test')
  assert.equal(call.body.from, DEFAULT_INTAKE_SENDER)
  assert.equal(call.headers['Idempotency-Key'], 'vs-intake-00000000-0000-0000-0000-00000000f001')
  assert.match(String(call.body.subject), /^New intake — Test Person <b> \(Housing\)$/)
  assert.equal(String(call.body.html).includes('<script>'), false)
  assert.equal(String(call.body.html).includes('&lt;script&gt;'), true)
})

test('a contact message gets its own subject line', () => {
  const email = buildIntakeEmail({ ...sample, source: 'contact', full_name: 'Line\nBreak' })
  assert.equal(email.subject, 'New website message — Line Break (Housing)')
  assert.match(email.text, /New website message from/)
})

test('the staff queue link uses the host with a valid certificate', () => {
  const email = buildIntakeEmail(sample)
  assert.equal(STAFF_APP_URL, 'https://www.myvizionz.org')
  assert.match(email.html, /https:\/\/www\.myvizionz\.org\/admin\/intakes/)
})

test('missing key or recipients is reported, not thrown, and nothing is sent', async () => {
  const { calls, fetcher } = fakeFetch()
  const noKey = await sendIntakeNotification(sample, { INTAKE_NOTIFICATION_EMAILS: 'a@example.test' }, fetcher)
  const noTo = await sendIntakeNotification(sample, { RESEND_API_KEY: 'fake' }, fetcher)
  assert.equal(noKey.sent, false)
  assert.equal(noTo.sent, false)
  assert.equal(calls.length, 0)
})

test('a provider rejection is reported without echoing personal details', async () => {
  const { fetcher } = fakeFetch(403, { name: 'validation_error', message: 'domain not verified for test.person@example.test' })
  const logged: unknown[] = []
  const original = console.error
  console.error = (...args: unknown[]) => { logged.push(args) }
  try {
    const result = await sendIntakeNotification(sample, env, fetcher)
    assert.deepEqual(result, { sent: false, reason: 'email provider returned 403 (validation_error)' })
  } finally {
    console.error = original
  }
  const text = JSON.stringify(logged)
  assert.equal(text.includes('test.person@example.test'), false)
  assert.equal(text.includes('Test Person'), false)
  assert.equal(text.includes('505-555-0100'), false)
})

test('a saved contact message emails staff and says so; the visitor is not emailed', async () => {
  const notified: string[] = []
  const result = await saveWebsiteMessage({
    kind: 'contact', name: 'Test Person', email: 'test.person@example.test', message: 'Fake message', consent_given: true,
    notify_email: 'attacker@example.test',
  }, async () => ({ error: null }), '00000000-0000-0000-0000-00000000f002', async (row) => {
    notified.push(row.id)
    assert.equal(JSON.stringify(row).includes('attacker@example.test'), false)
    return true
  })
  assert.deepEqual(notified, ['00000000-0000-0000-0000-00000000f002'])
  assert.equal(result.ok && result.emailSent === false && result.staffNotified === true, true)
  if (result.ok) assert.match(savedMessage(result, 'contact'), /has been notified/)
})

test('a failed save never emails staff, and a failed email still counts as saved', async () => {
  let notifyCalls = 0
  const failed = await saveWebsiteMessage(
    { kind: 'contact', name: 'Test Person', email: 'test.person@example.test', message: 'Fake', consent_given: true },
    async () => ({ error: { message: 'permission denied' } }), undefined, async () => { notifyCalls += 1; return true },
  )
  assert.equal(failed.ok, false)
  assert.equal(notifyCalls, 0)
  const saved = await saveWebsiteMessage(
    { kind: 'contact', name: 'Test Person', email: 'test.person@example.test', message: 'Fake', consent_given: true },
    async () => ({ error: null }), '00000000-0000-0000-0000-00000000f003', async () => { throw new Error('boom') },
  )
  assert.equal(saved.ok && saved.staffNotified === false, true)
  if (saved.ok) assert.match(savedMessage(saved, 'contact'), /No email was sent/)
})

test('newsletter signups do not email staff', async () => {
  let notifyCalls = 0
  const result = await saveWebsiteMessage({ kind: 'newsletter', email: 'reader@example.test' }, async () => ({ error: null }), undefined, async () => { notifyCalls += 1; return true })
  assert.equal(result.ok, true)
  assert.equal(notifyCalls, 0)
})

test('both public forms use the shared staff email and neither takes recipients from the visitor', () => {
  assert.match(actionsSource, /sendIntakeNotification\(/)
  assert.match(routeSource, /notifyStaffOfIntake\('contact'/)
  assert.equal(actionsSource.includes('notify_email'), false)
  assert.equal(routeSource.includes('notify_email'), false)
})
