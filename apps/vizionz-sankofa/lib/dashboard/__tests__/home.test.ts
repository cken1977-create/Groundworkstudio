import assert from 'node:assert/strict'
import test from 'node:test'
import {
  STALE_INTAKE_DAYS, activityPhrase, actorLabel, canEditDashboard, isStaleIntake, missingChecklistLines, mountainWeekStart,
} from '../home'

test('the week starts Monday at midnight Mountain time', () => {
  const wednesday = mountainWeekStart(new Date('2026-12-09T18:00:00.000Z'))
  assert.equal(wednesday.toISOString(), '2026-12-07T07:00:00.000Z')
  const sunday = mountainWeekStart(new Date('2026-12-13T20:00:00.000Z'))
  assert.equal(sunday.toISOString(), '2026-12-07T07:00:00.000Z')
  const nextMonday = mountainWeekStart(new Date('2026-12-14T08:00:00.000Z'))
  assert.equal(nextMonday.toISOString(), '2026-12-14T07:00:00.000Z')
})

test('an open intake with no activity for 14 days is stale', () => {
  const now = new Date('2026-12-07T15:00:00.000Z')
  const fresh = new Date(now.getTime() - (STALE_INTAKE_DAYS - 1) * 86400000).toISOString()
  const old = new Date(now.getTime() - STALE_INTAKE_DAYS * 86400000).toISOString()
  assert.equal(isStaleIntake('new', fresh, now), false)
  assert.equal(isStaleIntake('in_progress', old, now), true)
  assert.equal(isStaleIntake('resolved', old, now), false)
  assert.equal(isStaleIntake('closed_no_response', old, now), false)
})

test('activity lines name the act and not the stored record', () => {
  assert.equal(activityPhrase('EXPORT', 'vs_housing_forms'), 'exported a housing form')
  assert.equal(activityPhrase('INSERT', 'intake_requests'), 'added an intake')
  assert.equal(actorLabel('case.manager@example.test'), 'case.manager')
  assert.equal(actorLabel('system:postgres'), 'System')
  assert.equal(activityPhrase('UPDATE', 'participants').includes('{'), false)
})

test('leadership can view the dashboard and cannot edit it', () => {
  assert.equal(canEditDashboard('leadership_readonly'), false)
  assert.equal(canEditDashboard('case_manager'), true)
  assert.equal(canEditDashboard('operator'), true)
  assert.equal(canEditDashboard(null), false)
})

test('missing checklist lines skip optional blanks and name the client', () => {
  const lines = missingChecklistLines({
    asOf: '2026-12-07',
    cases: [{
      id: 'case-1',
      participantId: 'person-1',
      participantName: 'Amina Okonkwo',
      assistance: 'homeless_prevention',
      startedOn: '2026-03-02',
    }],
    formsByCase: { 'case-1': { rrhp_application: 'missing', self_certification: 'missing' } },
    marksByCase: { 'case-1': {} },
    signedOnByCase: { 'case-1': [] },
  })
  assert.equal(lines.some((line) => line.label.includes('Application')), true)
  assert.equal(lines.some((line) => line.label.includes('Self-certification')), false)
  assert.equal(lines[0].href, '/admin/participants/person-1?tab=forms')
})
