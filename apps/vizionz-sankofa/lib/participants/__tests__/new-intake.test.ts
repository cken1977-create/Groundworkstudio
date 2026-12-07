import assert from 'node:assert/strict'
import test from 'node:test'
import {
  canPromoteToKamili,
  canStartIntake,
  findDuplicates,
  validateNewIntake,
  type NewIntakeInput,
} from '../new-intake'

const base: NewIntakeInput = {
  first_name: 'Jane',
  last_name: 'Doe',
  preferred_name: '',
  date_of_birth: '1990-04-02',
  phone_primary: '',
  email: '',
  address_line1: '',
  city: '',
  state: '',
  zip: '',
  household_size: '',
  service_county: '',
  referral_source: '',
  intake_notes: '',
  case_manager_id: '',
  housing_assistance: '',
  next_step: 'housing_forms',
  confirm_duplicate: false,
}

test('executives, operators and case managers can start an intake; leadership cannot', () => {
  assert.equal(canStartIntake('executive'), true)
  assert.equal(canStartIntake('operator'), true)
  assert.equal(canStartIntake('case_manager'), true)
  assert.equal(canStartIntake('leadership_readonly'), false)
  assert.equal(canStartIntake(null), false)
})

test('only executives and operators promote to Kamili', () => {
  assert.equal(canPromoteToKamili('executive'), true)
  assert.equal(canPromoteToKamili('operator'), true)
  assert.equal(canPromoteToKamili('case_manager'), false)
  assert.equal(canPromoteToKamili('leadership_readonly'), false)
})

test('a basic intake is cleaned, defaults to walk-in and NM', () => {
  const result = validateNewIntake({ ...base, first_name: '  Jane ', last_name: 'Doe  ' }, '2026-12-07')
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.value.first_name, 'Jane')
  assert.equal(result.value.referral_source, 'walk_in')
  assert.equal(result.value.state, 'NM')
  assert.equal(result.value.date_of_birth, '1990-04-02')
})

test('missing names, bad dates, and bad emails are refused', () => {
  assert.equal(validateNewIntake({ ...base, last_name: '' }, '2026-12-07').ok, false)
  assert.equal(validateNewIntake({ ...base, date_of_birth: '2026-02-30' }, '2026-12-07').ok, false)
  assert.equal(validateNewIntake({ ...base, date_of_birth: '2027-01-01' }, '2026-12-07').ok, false)
  assert.equal(validateNewIntake({ ...base, email: 'not-an-email' }, '2026-12-07').ok, false)
  assert.equal(validateNewIntake({ ...base, household_size: '0' }, '2026-12-07').ok, false)
})

test('opening the RR-HP Application needs housing assistance and a county', () => {
  assert.equal(validateNewIntake({ ...base, next_step: 'application' }, '2026-12-07').ok, false)
  assert.equal(validateNewIntake({ ...base, next_step: 'application', housing_assistance: 'rapid_rehousing' }, '2026-12-07').ok, false)
  assert.equal(
    validateNewIntake({ ...base, next_step: 'application', housing_assistance: 'rapid_rehousing', service_county: 'lea' }, '2026-12-07').ok,
    true,
  )
})

const roster = [
  { id: 'a', first_name: 'Jane', last_name: 'Doe', intake_date: '2026-01-05', status: 'active', dob: '1990-04-02', dob_year: 1990 },
  { id: 'b', first_name: 'JANE', last_name: 'doe', intake_date: '2025-06-01', status: 'closed', dob: '1975-09-09', dob_year: 1975 },
  { id: 'c', first_name: 'Jane', last_name: 'Doe', intake_date: '2024-02-02', status: 'intake', dob: null, dob_year: 1990 },
  { id: 'd', first_name: 'Jane', last_name: 'Doe', intake_date: '2023-02-02', status: 'intake', dob: null, dob_year: null },
  { id: 'e', first_name: 'John', last_name: 'Doe', intake_date: '2023-02-02', status: 'intake', dob: '1990-04-02', dob_year: 1990 },
]

test('duplicate check flags same name + same date of birth first', () => {
  const matches = findDuplicates({ first_name: 'jane', last_name: ' Doe ', date_of_birth: '1990-04-02' }, roster)
  assert.deepEqual(matches.map((m) => m.id), ['a', 'c', 'd'])
  assert.equal(matches[0].strength, 'same_name_and_dob')
  assert.equal(matches[1].strength, 'same_name_and_birth_year')
  assert.equal(matches[2].strength, 'same_name')
})

test('same name with a different known date of birth is not a duplicate', () => {
  const matches = findDuplicates({ first_name: 'Jane', last_name: 'Doe', date_of_birth: '2001-01-01' }, roster)
  assert.deepEqual(matches.map((m) => m.id), ['d'])
})

test('without a date of birth, every same-name client is a possible duplicate', () => {
  const matches = findDuplicates({ first_name: 'Jane', last_name: 'Doe', date_of_birth: null }, roster)
  assert.deepEqual(matches.map((m) => m.id).sort(), ['a', 'b', 'c', 'd'])
})
