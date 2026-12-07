import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { PDFDocument } from 'pdf-lib'

const pdfParse = createRequire(import.meta.url)('pdf-parse') as (data: Buffer) => Promise<{ text: string }>
import { ageOn, autofill, casePatchFromAnswers } from '../autofill'
import { canReadHousing, canReadRestricted, canWriteHousing, ssnForExport, stripSensitive } from '../access'
import { FormLockedError, reviseSignedForm, signForm, type VersionedForm } from '../signatures'
import { assetIncome, rentCalculation } from '../calculator'
import { amiAmount, fmrAmount, limitFor } from '../limits'
import { addMonths, checklistView, recertFlag } from '../checklist'
import { fillOfficialPdf } from '../pdf'
import { FUTURE_FORMS, formByKey, isOpenableForm, requiredSignatureSlots } from '../registry'
import { workbookCells } from '../workbook'
import { logoBox } from '../pdf'
import { queueCounts, latestByCaseAndForm } from '../queue'

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const asOf = '2026-06-15'

const client = {
  firstName: 'Amina',
  lastName: 'Okonkwo',
  phone: '505-555-0142',
  email: 'amina.okonkwo@example.test',
  addressLine1: '12 Sample Road',
  city: 'Albuquerque',
  state: 'NM',
  zip: '87108',
  county: 'bernalillo',
  householdSize: 2,
  dateOfBirth: '1990-04-02',
  members: [{ name: 'Lila Okonkwo', relationship: 'Child', dateOfBirth: '2018-03-01' }],
  staffName: 'Test Case Manager',
}

test('autofill uses the client record and earlier forms, and never copies a date of birth or SSN', () => {
  assert.equal(ageOn('1990-04-02', asOf), 36)
  assert.equal(ageOn('2018-03-01', asOf), 8)
  const first = autofill('rrhp_application', client, { county: 'bernalillo', assistanceType: 'homeless_prevention' }, [], asOf)
  assert.equal(first.answers.head_name, 'Amina Okonkwo')
  assert.equal(first.answers.phone, '505-555-0142')
  assert.match(String(first.answers.address), /12 Sample Road/)
  assert.equal(first.answers.county, 'Bernalillo')
  const members = first.answers.members as { name: string; age: string }[]
  assert.equal(members[0].age, '36')
  assert.equal(members[1].name, 'Lila Okonkwo')
  assert.equal(members[1].age, '8')
  const packed = JSON.stringify(first)
  assert.equal(packed.includes('1990-04-02'), false)
  assert.equal(packed.includes('2018-03-01'), false)

  const next = autofill('rental_assistance_agreement', client, {
    county: 'lea',
    landlordName: 'Sample Landlord',
    unitAddress: '400 Test Ave',
    contractRent: 900,
    bedrooms: 2,
  }, [{
    formKey: 'rrhp_application',
    answers: { income_lines: [{ name: 'Amina Okonkwo', source: 'Wages', amount: '800', frequency: 'monthly' }], head_name: 'Amina Okonkwo' },
    restricted: { fleeing_dv: true },
    signedAt: '2026-06-01',
  }], asOf)
  assert.equal((next.answers.income_lines as { source: string }[])[0].source, 'Wages')
  assert.equal(next.answers.payee_name, 'Sample Landlord')
  assert.equal(next.answers.county, 'Lea')
  assert.equal(next.restricted.fleeing_dv, true)
  assert.equal(JSON.stringify(next.answers).includes('fleeing_dv'), false)
  assert.deepEqual(casePatchFromAnswers({ landlord_name: 'Sample Landlord', unit_address: '400 Test Ave', bedrooms: 2, contract_rent: 900 }), {
    landlordName: 'Sample Landlord',
    unitAddress: '400 Test Ave',
    bedrooms: 2,
    contractRent: 900,
  })
  assert.equal(JSON.stringify(stripSensitive({ ssn: '000-00-0000', head_name: 'Amina', nested: { date_of_birth: '1990-04-02' } })), '{"head_name":"Amina","nested":{}}')
})

test('a signed form locks, and a change is a new version', () => {
  const draft: VersionedForm = {
    id: 'form-1',
    version: 1,
    status: 'draft',
    answers: { head_name: 'Amina Okonkwo' },
    restricted: { fleeing_dv: true },
    signatures: [],
    signedAt: null,
    supersedesId: null,
  }
  const partial = signForm(draft, ['client', 'staff'], { slot: 'client', typedName: 'Amina Okonkwo', signedAt: '2026-06-15T15:00:00Z', image: png })
  assert.equal(partial.status, 'draft')
  assert.equal(partial.signedAt, null)
  const signed = signForm(partial, ['client', 'staff'], { slot: 'staff', typedName: 'Test Case Manager', signedAt: '2026-06-15T15:05:00Z', image: png })
  assert.equal(signed.status, 'signed')
  assert.equal(signed.signedAt, '2026-06-15T15:05:00Z')
  assert.throws(() => signForm(signed, ['client', 'staff'], { slot: 'client', typedName: 'Someone', signedAt: '2026-06-16T00:00:00Z', image: png }), FormLockedError)
  const revised = reviseSignedForm(signed, 'form-2')
  assert.equal(signed.status, 'signed')
  assert.equal(signed.version, 1)
  assert.equal(revised.status, 'draft')
  assert.equal(revised.version, 2)
  assert.equal(revised.supersedesId, 'form-1')
  assert.equal(revised.signatures.length, 0)
  assert.equal(revised.answers.head_name, 'Amina Okonkwo')
  assert.equal(revised.restricted.fleeing_dv, true)
  revised.answers.head_name = 'Changed'
  assert.equal(signed.answers.head_name, 'Amina Okonkwo')
})

test('case managers stay on their caseload, leadership is read-only, and restricted answers stay narrow', () => {
  for (const role of ['executive', 'operator', 'leadership_readonly'] as const) {
    assert.equal(canReadHousing(role, false), true)
  }
  assert.equal(canReadHousing('case_manager', true), true)
  assert.equal(canReadHousing('case_manager', false), false)
  assert.equal(canReadHousing(null, true), false)
  assert.equal(canWriteHousing('leadership_readonly', true), false)
  assert.equal(canWriteHousing('case_manager', false), false)
  assert.equal(canWriteHousing('operator', false), true)
  assert.equal(canReadRestricted('executive', false), true)
  assert.equal(canReadRestricted('case_manager', true), true)
  assert.equal(canReadRestricted('case_manager', false), false)
  assert.equal(canReadRestricted('operator', true), false)
  assert.equal(canReadRestricted('leadership_readonly', true), false)
  assert.equal(ssnForExport('rrhp_application', '000-00-0000'), null)
  assert.equal(ssnForExport('declaration_no_income', '000-00-0000'), '000-00-0000')
  assert.equal(ssnForExport('declaration_no_income', '  '), null)
})

test('income and rent math follows the workbook, and 2026 Bernalillo and Lea limits are present', () => {
  const bernalillo = limitFor('bernalillo')
  const lea = limitFor('lea')
  assert.ok(bernalillo && lea)
  assert.equal(amiAmount(bernalillo, 1, 30), 21100)
  assert.equal(amiAmount(bernalillo, 4, 50), 50200)
  assert.equal(fmrAmount(bernalillo, 0), 1009)
  assert.equal(amiAmount(lea, 1, 30), 18450)
  assert.equal(lea.median, 92200)
  assert.equal(lea.staffEditable, false)
  const assets = assetIncome([{ faceValue: 60000, costToConvert: 0, anticipatedAnnual: 0 }])
  assert.equal(assets.totalCash, 60000)
  assert.equal(assets.imputedCounted, 240)
  assert.equal(assets.finalAssetIncome, 240)
  const none = assetIncome([{ faceValue: 40000, costToConvert: 0, anticipatedAnnual: 100 }])
  assert.equal(none.imputedCounted, 0)
  assert.equal(none.finalAssetIncome, 100)
  const result = rentCalculation({
    wages: 12000,
    periodic: 0,
    inLieu: 0,
    welfare: 0,
    allowancesIncome: 0,
    business: 0,
    armedForces: 0,
    dependents: 1,
    elderlyOrDisabled: false,
    childcare: 0,
    disabilityAssistance: 0,
    medical: 0,
    householdSize: 1,
    bedrooms: 0,
    actualRent: 800,
    utilityAllowance: 50,
    fmr: 1009,
    amiLimit: 21100,
    unitRent: 800,
    tenantUtilityAllowance: 50,
    assets: [],
    assistance: 'homeless_prevention',
    standard: 'esg_30',
  })
  assert.equal(result.annualGross, 12000)
  assert.equal(result.monthlyGross, 1000)
  assert.equal(result.dependentAllowance, 480)
  assert.equal(result.annualAdjusted, 11520)
  assert.equal(result.monthlyAdjusted, 960)
  assert.equal(result.thirtyPercent, 288)
  assert.equal(result.tenPercent, 100)
  assert.equal(result.tenantPayment, 238)
  assert.equal(result.subsidy, 562)
  assert.equal(result.rentWithinFmr, true)
  assert.equal(result.qualifies, true)
  const atLimit = rentCalculation({ ...resultAsInput(result), wages: 21100, amiLimit: 21100, assistance: 'homeless_prevention', standard: 'esg_30', dependents: 0, actualRent: 0, utilityAllowance: 0, unitRent: 0, tenantUtilityAllowance: 0, fmr: 0 })
  assert.equal(atLimit.qualifies, false)
  const rrh = rentCalculation({ ...atLimit, wages: 21100, periodic: 0, inLieu: 0, welfare: 0, allowancesIncome: 0, business: 0, armedForces: 0, dependents: 0, elderlyOrDisabled: false, childcare: 0, disabilityAssistance: 0, medical: 0, actualRent: 0, utilityAllowance: 0, fmr: 0, amiLimit: 21100, unitRent: 0, tenantUtilityAllowance: 0, assets: [], assistance: 'rapid_rehousing', standard: 'esg_30' })
  assert.equal(rrh.annualGross, 21100)
  assert.equal(rrh.qualifies, true)
})

test('recertification is 3 months for prevention and 11 months for rapid rehousing', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2026-01-15', 3), '2026-04-15')
  const prevention = recertFlag({ assistance: 'homeless_prevention', startedOn: '2026-01-15', signedOn: [], asOf: '2026-04-16' })
  assert.equal(prevention.dueOn, '2026-04-15')
  assert.equal(prevention.state, 'overdue')
  const rehousing = recertFlag({ assistance: 'rapid_rehousing', startedOn: '2026-01-15', signedOn: ['2026-02-01'], asOf: '2026-06-01' })
  assert.equal(rehousing.dueOn, '2027-01-01')
  assert.equal(rehousing.state, 'ok')
  assert.match(rehousing.label, /eleventh full month/)
  assert.match(prevention.label, /3 months/)
  const rows = checklistView({
    marks: { identification: 'done' },
    forms: { rrhp_application: 'signed', housing_stability_plan: 'draft' },
    recert: prevention,
  })
  assert.equal(rows.find((row) => row.item.key === 'application')?.state, 'done')
  assert.equal(rows.find((row) => row.item.key === 'identification')?.state, 'done')
  assert.equal(rows.find((row) => row.item.key === 'housing_plan')?.state, 'draft')
  assert.equal(rows.find((row) => row.item.key === 'self_certification')?.state, 'optional')
  assert.equal(isOpenableForm('habitability'), false)
  assert.equal(FUTURE_FORMS.some((form) => form.key === 'vawa_certification' && form.restricted), true)
  assert.ok(formByKey('rrhp_application'))
  assert.deepEqual(queueCounts([
    { status: 'draft', filled: 0, required: 2 },
    { status: 'draft', filled: 1, required: 2 },
    { status: 'signed', filled: 2, required: 2 },
  ]), { draftsInProgress: 1, awaitingSignature: 1 })
  assert.equal(latestByCaseAndForm([
    { caseId: 'c', formKey: 'rrhp_application', version: 1 },
    { caseId: 'c', formKey: 'rrhp_application', version: 2 },
    { caseId: 'c', formKey: 'zero_income', version: 1 },
  ]).length, 2)
})

test('the official PDF keeps the blank form and does not print a Social Security number unless that form asks for one', async () => {
  const application = await fillOfficialPdf('rrhp_application', {
    head_name: 'Amina Okonkwo',
    phone: '505-555-0142',
    county: 'Bernalillo',
    ssn: '000-00-9999',
    date_of_birth: '1990-04-02',
  }, [{ slot: 'client', typedName: 'Amina Okonkwo', signedAt: '2026-06-15T15:00:00Z', image: png }])
  const parsed = await pdfParse(Buffer.from(application))
  assert.match(parsed.text, /ESG\/HOME-ARP RR-HP APPLICATION/)
  assert.match(parsed.text, /Amina Okonkwo/)
  assert.equal(parsed.text.includes('000-00-9999'), false)
  assert.equal(parsed.text.includes('1990-04-02'), false)
  const opened = await PDFDocument.load(application)
  assert.equal(opened.getPageCount(), 3)
  const { PDFName, PDFDict } = await import('pdf-lib')
  let images = 0
  for (const page of opened.getPages()) {
    const resources = page.node.lookup(PDFName.of('Resources'))
    if (!(resources instanceof PDFDict)) continue
    const xObject = resources.lookup(PDFName.of('XObject'), PDFDict)
    if (xObject instanceof PDFDict) images += xObject.keys().length
  }
  assert.ok(images >= opened.getPageCount(), 'each exported page carries the logo')
  const box = logoBox(612, 792)
  assert.ok(box.width / 72 >= 0.6 && box.width / 72 <= 0.9)
  assert.ok(box.x + box.width <= 70, 'logo stays left of the printed fields')
  assert.ok(792 - box.y <= 62, 'logo stays above the printed body')
  const declaration = await fillOfficialPdf('declaration_no_income', { head_name: 'Amina Okonkwo' }, [], '000-00-9999')
  const declared = await pdfParse(Buffer.from(declaration))
  assert.match(declared.text, /Amina Okonkwo/)
  assert.match(declared.text, /000-00-9999/)
  assert.equal((await PDFDocument.load(declaration)).getPageCount(), 2)
  const cells = workbookCells({
    wages: 12000, periodic: 0, inLieu: 0, welfare: 0, allowancesIncome: 0, business: 0, armedForces: 0,
    dependents: 1, elderlyOrDisabled: false, childcare: 0, disabilityAssistance: 0, medical: 0,
    actualRent: 0, utilityAllowance: 0, fmr: 1009, amiLimit: 21100, unitRent: 0, tenantUtilityAllowance: 0,
    assets: [], assistance: 'homeless_prevention', standard: 'esg_30',
  }, rentCalculation({
    wages: 12000, periodic: 0, inLieu: 0, welfare: 0, allowancesIncome: 0, business: 0, armedForces: 0,
    dependents: 1, elderlyOrDisabled: false, childcare: 0, disabilityAssistance: 0, medical: 0,
    actualRent: 0, utilityAllowance: 0, fmr: 1009, amiLimit: 21100, unitRent: 0, tenantUtilityAllowance: 0,
    assets: [], assistance: 'homeless_prevention', standard: 'esg_30',
  }), 'Amina Okonkwo', '2026-06-15')
  assert.equal(cells.find((cell) => cell.cell === 'G16')?.value, 12000)
  assert.equal(cells.find((cell) => cell.cell === 'G41')?.value, 12000)
  assert.equal(cells.some((cell) => String(cell.value).includes('1990')), false)
})

function resultAsInput(result: { annualGross: number }): Parameters<typeof rentCalculation>[0] {
  return {
    wages: result.annualGross,
    periodic: 0, inLieu: 0, welfare: 0, allowancesIncome: 0, business: 0, armedForces: 0,
    dependents: 0, elderlyOrDisabled: false, childcare: 0, disabilityAssistance: 0, medical: 0,
    actualRent: 0, utilityAllowance: 0, fmr: 0, amiLimit: 21100, unitRent: 0, tenantUtilityAllowance: 0,
    assets: [], assistance: 'homeless_prevention', standard: 'esg_30',
  }
}

test('duplication of benefits requires the landlord and both client signatures', () => {
  const form = formByKey('duplication_of_benefits')
  assert.ok(form)
  assert.deepEqual(requiredSignatureSlots(form), ['landlord', 'client', 'client_2'])
  assert.equal(form.signatures.find((slot) => slot.slot === 'client_2')?.label, 'Second client')
  assert.ok(form.sections.some((section) => section.fields.some((field) => field.key === 'client_2_name' && field.label === 'Second client')))

  const draft: VersionedForm = {
    id: 'dob-1', version: 1, status: 'draft', answers: {}, restricted: {}, signatures: [], signedAt: null, supersedesId: null,
  }
  const required = requiredSignatureSlots(form)
  const allowed = form.signatures.map((slot) => slot.slot)
  const landlord = signForm(draft, required, { slot: 'landlord', typedName: 'Sample Property LLC', signedAt: '2026-12-01T18:00:00Z', image: png }, allowed)
  const oneClient = signForm(landlord, required, { slot: 'client', typedName: 'Amina Okonkwo', signedAt: '2026-12-02T18:00:00Z', image: png }, allowed)
  assert.equal(oneClient.status, 'draft', 'landlord plus one client is not enough')
  const bothClients = signForm(oneClient, required, { slot: 'client_2', typedName: 'Kwame Okonkwo', signedAt: '2026-12-03T18:00:00Z', image: png }, allowed)
  assert.equal(bothClients.status, 'signed')
})

test('the printed duplication of benefits form puts both client names on the Client line and signatures and dates on their lines', async () => {
  const textOf = async (pdf: Uint8Array) => {
    const doc = await PDFDocument.load(pdf)
    assert.equal(doc.getPageCount(), 1)
    return (await pdfParse(Buffer.from(pdf))).text
  }

  // Blank printable copy: the official lines are all there and nothing is filled in.
  const blank = await fillOfficialPdf('duplication_of_benefits', {}, [])
  const blankText = await textOf(blank)
  assert.match(blankText, /Client:/)
  assert.match(blankText, /Address:/)
  assert.equal((blankText.match(/Client Signature/g) ?? []).length, 2, 'two client signature lines print')
  assert.equal((blankText.match(/Date/g) ?? []).length >= 3, true, 'landlord and both client date lines print')
  assert.equal(blankText.includes('Okonkwo'), false)

  const answers = {
    client_name: 'Amina Okonkwo',
    client_2_name: 'Kwame Okonkwo',
    client_address: '12 Sample Road, Albuquerque, NM 87108',
    landlord_name: 'Sample Property LLC',
  }
  const filled = await fillOfficialPdf('duplication_of_benefits', answers, [])
  const filledText = await textOf(filled)
  assert.match(filledText, /Amina Okonkwo and Kwame Okonkwo/)

  const { stampsFor } = await import('../pdf')
  const stamps = stampsFor('duplication_of_benefits', answers, [
    { slot: 'landlord', typedName: 'Sample Property LLC', signedAt: '2026-12-01T18:00:00Z' },
    { slot: 'client', typedName: 'Amina Okonkwo', signedAt: '2026-12-02T18:00:00Z' },
    { slot: 'client_2', typedName: 'Kwame Okonkwo', signedAt: '2026-12-03T18:00:00Z' },
  ])
  // Lines measured from the blank PDF, as distance from the top of the page.
  const lines = { client: 164.2, address: 191.0, landlord: 271.6, clientSig: 367.0, client2Sig: 407.3 }
  const topOf = (text: string, xMin: number, xMax: number) => {
    const hits = stamps.texts.filter((stamp) => stamp.text === text && stamp.x >= xMin && stamp.x <= xMax)
    assert.equal(hits.length, 1, `one "${text}" between x ${xMin} and ${xMax}`)
    return 792 - hits[0].y
  }
  const onLine = (baselineTop: number, lineTop: number, label: string) => {
    assert.ok(baselineTop <= lineTop && baselineTop >= lineTop - 5, `${label}: baseline ${baselineTop} sits on the line at ${lineTop}`)
  }
  onLine(topOf('Amina Okonkwo and Kwame Okonkwo', 103, 360), lines.client, 'both client names')
  onLine(topOf('12 Sample Road, Albuquerque, NM 87108', 113, 360), lines.address, 'address')
  onLine(topOf('Sample Property LLC', 72, 288), lines.landlord, 'landlord signature')
  onLine(topOf('2026-12-01', 396, 540), lines.landlord, 'landlord date')
  onLine(topOf('Amina Okonkwo', 72, 288), lines.clientSig, 'first client signature')
  onLine(topOf('2026-12-02', 396, 540), lines.clientSig, 'first client date')
  onLine(topOf('Kwame Okonkwo', 72, 288), lines.client2Sig, 'second client signature')
  onLine(topOf('2026-12-03', 396, 540), lines.client2Sig, 'second client date')
})
