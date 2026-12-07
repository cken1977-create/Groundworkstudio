// Place answers on Housing New Mexico's blank PDFs.
// Coordinates are PDF points (origin at the bottom left) measured from the
// official files. A signed form also receives the drawn signature and the
// typed name.

import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { formByKey } from './registry'
import type { SignatureStamp } from './signatures'

export type PlacedText = { page: number; x: number; y: number; text: string; size?: number; maxWidth?: number; fitOneLine?: boolean }
export type PlacedImage = { page: number; x: number; y: number; width: number; height: number; dataUrl: string }

const PAGE_HEIGHT = 792
const LOGO_FILE = 'vizionz-sankofa-original-logo.png'

// Top-left mark, 0.6 to 0.9 inch, kept above and left of the printed body.
export function logoBox(pageWidth: number, pageHeight: number): { x: number; y: number; width: number; height: number } {
  const preferred = 0.68 * 72
  const margin = 8
  let width = Math.min(preferred, pageWidth * 0.12)
  let height = width
  if (width / 72 < 0.6) width = height = 0.6 * 72
  if (width / 72 > 0.9) width = height = 0.9 * 72
  let box = { x: margin, y: pageHeight - margin - height, width, height }
  const bottomFromTop = pageHeight - box.y
  const right = box.x + box.width
  if (bottomFromTop > 62 || right > 70) {
    const shrunk = 0.6 * 72
    box = { x: 6, y: pageHeight - 6 - shrunk, width: shrunk, height: shrunk }
  }
  return box
}

function logoFile(): string | null {
  const candidates = [
    path.join(process.cwd(), 'public', LOGO_FILE),
    path.join(process.cwd(), 'apps/vizionz-sankofa/public', LOGO_FILE),
  ]
  return candidates.find((file) => existsSync(file)) ?? null
}

function baseline(topEdge: number): number {
  return PAGE_HEIGHT - topEdge
}

function asText(value: unknown): string {
  if (value === null || value === undefined || value === false || value === '') return ''
  if (value === true) return 'X'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  return String(value).trim()
}

function money(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return asText(value)
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((row) => row && typeof row === 'object') as Record<string, unknown>[] : []
}

function put(out: PlacedText[], page: number, x: number, top: number, value: unknown, size = 10, maxWidth = 220) {
  const text = asText(value)
  if (!text) return
  out.push({ page, x, y: baseline(top), text, size, maxWidth })
}

// Like put, but long text shrinks to stay on one line instead of wrapping down
// onto the next printed line.
function putOneLine(out: PlacedText[], page: number, x: number, top: number, value: unknown, size = 10, maxWidth = 220) {
  const text = asText(value)
  if (!text) return
  out.push({ page, x, y: baseline(top), text, size, maxWidth, fitOneLine: true })
}

function mark(out: PlacedText[], page: number, x: number, top: number, value: unknown) {
  if (value === true || value === 'yes' || value === 'X') out.push({ page, x, y: baseline(top), text: 'X', size: 11, maxWidth: 16 })
}

export function blankDirectory(): string {
  const candidates = [
    path.join(process.cwd(), 'private/housing-nm/blanks'),
    path.join(process.cwd(), 'apps/vizionz-sankofa/private/housing-nm/blanks'),
  ]
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0]
}

export function readBlank(fileName: string): Buffer {
  return readFileSync(path.join(blankDirectory(), fileName))
}

export function stampsFor(
  formKey: string,
  answers: Record<string, unknown>,
  signatures: SignatureStamp[],
  officialSsn: string | null = null,
): { texts: PlacedText[]; images: PlacedImage[] } {
  const texts: PlacedText[] = []
  const images: PlacedImage[] = []
  const sig = (slot: string) => signatures.find((row) => row.slot === slot)

  const placeSig = (slot: string, page: number, x: number, top: number) => {
    const row = sig(slot)
    if (!row) return
    put(texts, page, x, top, row.typedName, 10, 180)
    put(texts, page, x + 200, top, row.signedAt.slice(0, 10), 10, 90)
    if (row.image) {
      images.push({ page, x, y: baseline(top) + 12, width: 140, height: 36, dataUrl: row.image })
    }
  }

  if (formKey === 'rrhp_application') {
    put(texts, 0, 110, 121, answers.head_name, 11, 260)
    put(texts, 0, 440, 121, answers.phone, 11, 140)
    put(texts, 0, 160, 151, answers.address, 10, 220)
    put(texts, 0, 445, 151, answers.county, 11, 140)
    put(texts, 0, 470, 220, answers.household_size, 11, 40)
    rows(answers.members).slice(0, 6).forEach((row, index) => {
      const top = 290 + index * 16
      put(texts, 0, 78, top, row.name, 10, 200)
      put(texts, 0, 320, top, row.age, 10, 40)
    })
    rows(answers.income_lines).slice(0, 4).forEach((row, index) => {
      const top = 490 + index * 16
      put(texts, 0, 78, top, row.name, 9, 110)
      put(texts, 0, 190, top, row.source, 9, 120)
      put(texts, 0, 320, top, row.amount, 9, 70)
      put(texts, 0, 400, top, row.frequency, 9, 90)
    })
    mark(texts, 0, 78, 610, answers.asset_checking)
    mark(texts, 0, 78, 626, answers.asset_savings)
    mark(texts, 0, 78, 642, answers.asset_retirement)
    mark(texts, 0, 78, 657, answers.asset_annuities)
    put(texts, 1, 80, 160, answers.option_1, 10, 200)
    put(texts, 1, 360, 160, answers.option_1_date, 10, 100)
    put(texts, 1, 80, 210, answers.option_2, 10, 200)
    put(texts, 1, 80, 260, answers.option_3, 10, 200)
    mark(texts, 1, 78, 400, answers.achievable === 'yes' ? true : false)
    placeSig('client', 2, 180, 207)
    placeSig('staff', 2, 180, 326)
  }

  if (formKey === 'cert_homeless_shelter' || formKey === 'cert_homeless_rrhp') {
    put(texts, 0, 200, 105, answers.head_name, 11, 220)
    put(texts, 0, 450, 105, answers.form_date, 11, 100)
    put(texts, formKey === 'cert_homeless_shelter' ? 1 : 2, 80, 560, answers.documentation, 9, 460)
    put(texts, formKey === 'cert_homeless_shelter' ? 1 : 2, 180, 640, answers.staff_name, 10, 250)
    placeSig('staff', formKey === 'cert_homeless_shelter' ? 1 : 2, 180, 660)
  }

  if (formKey === 'self_certification') {
    put(texts, 0, 160, 150, answers.form_date, 10, 120)
    put(texts, 0, 220, 195, answers.head_name, 11, 250)
    put(texts, 0, 180, 229, answers.unit_address, 10, 360)
    put(texts, 0, 180, 252, answers.phone, 10, 110)
    put(texts, 0, 360, 252, answers.email, 10, 180)
    put(texts, 0, 80, 320, answers.cert_other, 10, 200)
    placeSig('client', 0, 200, 582)
    placeSig('staff', 0, 220, 605)
  }

  if (formKey === 'declaration_no_income') {
    put(texts, 0, 120, 130, answers.head_name, 11, 200)
    if (officialSsn) put(texts, 0, 370, 157, officialSsn, 11, 140)
    placeSig('client', 0, 200, 650)
    placeSig('staff', 0, 200, 620)
    put(texts, 1, 200, 180, answers.obtained_income, 10, 40)
    put(texts, 1, 200, 240, answers.bills_who, 10, 200)
    put(texts, 1, 200, 300, answers.pay_food, 10, 240)
  }

  if (formKey === 'self_declaration_income') {
    put(texts, 0, 160, 100, answers.head_name, 11, 280)
    rows(answers.income_lines).slice(0, 3).forEach((row, index) => {
      const top = 250 + index * 22
      put(texts, 0, 90, top, row.source, 10, 180)
      put(texts, 0, 300, top, row.amount, 10, 80)
      put(texts, 0, 420, top, row.frequency, 10, 100)
    })
    put(texts, 0, 50, 620, answers.third_party_efforts, 9, 500)
    const applicantTop = answers.has_income === 'no' ? 536 : 467
    placeSig('client', 0, 180, applicantTop)
    placeSig('staff', 0, 180, 730)
  }

  if (formKey === 'self_declaration_housing') {
    put(texts, 0, 170, 60, answers.head_name, 11, 280)
    put(texts, 0, 250, 140, answers.household_size, 11, 40)
    put(texts, 0, 360, 250, answers.eviction_days, 11, 40)
    put(texts, 0, 50, 540, answers.third_party_efforts, 9, 500)
    placeSig('client', 0, 180, 430)
    placeSig('staff', 0, 160, 640)
  }

  if (formKey === 'zero_income') {
    put(texts, 0, 80, 430, answers.rent_funds, 10, 460)
    put(texts, 0, 250, 615, answers.head_name, 10, 140)
    put(texts, 0, 250, 644, answers.case_manager_name, 10, 140)
    placeSig('client', 0, 78, 615)
    placeSig('staff', 0, 78, 644)
  }

  if (formKey === 'zero_assets') {
    put(texts, 0, 250, 604, answers.head_name, 10, 140)
    put(texts, 0, 250, 633, answers.case_manager_name, 10, 140)
    placeSig('client', 0, 78, 604)
    placeSig('staff', 0, 78, 633)
  }

  if (formKey === 'duplication_of_benefits') {
    // Measured from the blank: the Client line runs x 103-360 at top 164, the
    // Address line x 113-360 at top 191. Signature lines (x 72-288) and their
    // Date lines (x 396-540) sit at top 271.6 (landlord), 367.0 (client) and
    // 407.3 (second client). Text sits on a line when its baseline is about
    // 3 points above it, so `top` is the line minus 3.
    const clients = [asText(answers.client_name), asText(answers.client_2_name)].filter(Boolean).join(' and ')
    putOneLine(texts, 0, 108, 161, clients, 11, 248)
    putOneLine(texts, 0, 118, 188, answers.client_address, 10, 240)

    const onLine = (slot: string, lineTop: number, printedName?: unknown) => {
      const row = sig(slot)
      const top = lineTop - 3
      // A drawn signature is the signature; the typed name is only printed when
      // there is no drawing, so the two do not run into each other.
      const name = row ? (row.image ? '' : row.typedName) : printedName
      putOneLine(texts, 0, 78, top, name, 10, 206)
      if (row) putOneLine(texts, 0, 402, top, row.signedAt.slice(0, 10), 10, 134)
      if (row?.image) {
        // Drawn signature sits on the line, the same height as before.
        images.push({ page: 0, x: 80, y: baseline(lineTop) - 3, width: 140, height: 36, dataUrl: row.image })
      }
    }
    onLine('landlord', 271.6, answers.landlord_name)
    onLine('client', 367.0)
    onLine('client_2', 407.3)
  }

  if (formKey === 'housing_stability_plan') {
    put(texts, 0, 155, 126, answers.head_name, 11, 220)
    put(texts, 0, 440, 126, answers.plan_date, 10, 100)
    put(texts, 0, 340, 248, money(answers.monthly_income), 10, 80)
    put(texts, 2, 200, 147, answers.head_name, 10, 180)
    placeSig('client', 2, 200, 147)
    placeSig('staff', 2, 200, 171)
  }

  if (formKey === 'rental_assistance_agreement') {
    put(texts, 0, 180, 105, answers.payee_name, 10, 280)
    put(texts, 0, 180, 122, answers.payee_address, 10, 280)
    put(texts, 0, 180, 140, answers.payee_city_state_zip || answers.payee_phone, 10, 200)
    put(texts, 0, 180, 186, answers.tenant_names, 10, 280)
    put(texts, 0, 180, 203, answers.tenant_address, 10, 280)
    put(texts, 0, 180, 254, answers.agency_name, 10, 280)
    put(texts, 0, 180, 271, answers.agency_address, 10, 280)
    put(texts, 0, 180, 288, answers.agency_city_state_zip, 10, 200)
    put(texts, 0, 250, 405, money(answers.arrears_total), 10, 80)
    put(texts, 0, 260, 501, money(answers.rent_this_month), 10, 80)
    put(texts, 0, 260, 520, money(answers.tenant_portion), 10, 80)
    put(texts, 0, 260, 539, money(answers.agency_portion), 10, 80)
    put(texts, 0, 280, 360, answers.begin_date, 10, 90)
    put(texts, 0, 460, 360, answers.end_date, 10, 90)
    placeSig('owner', 1, 70, 176)
    placeSig('agency', 1, 320, 176)
    placeSig('tenant', 1, 70, 250)
  }

  if (formKey === 'client_file_checklist') {
    const initials = asText(answers.initials) || sig('staff')?.typedName?.split(' ').map((part) => part[0]).join('') || ''
    const marks = answers.marks && typeof answers.marks === 'object' ? answers.marks as Record<string, string> : {}
    const spots: Record<string, [number, number]> = {
      coordinated_intake: [0, 100],
      no_other_subsidy: [0, 132],
      hmis_duplicate_search: [0, 148],
      recert_calendar: [0, 180],
      application: [0, 258],
      identification: [0, 274],
      housing_plan: [0, 306],
      monthly_meeting: [0, 336],
      hmis_consent: [0, 415],
      eligibility: [0, 510],
      housing_status: [1, 38],
      income_worksheet: [1, 94],
      self_declaration_income: [1, 220],
      zero_income: [1, 204],
      rental_agreement: [1, 498],
      habitability: [1, 370],
    }
    for (const [key, spot] of Object.entries(spots)) {
      const state = marks[key]
      const shown = state === 'na' ? 'N/A' : state === 'done' || state === 'signed' ? initials : ''
      if (shown) put(texts, spot[0], 40, spot[1], shown, 9, 36)
    }
    put(texts, 1, 100, 705, answers.staff_name || sig('staff')?.typedName, 11, 180)
    put(texts, 1, 390, 705, sig('staff')?.signedAt?.slice(0, 10), 11, 90)
    placeSig('staff', 1, 110, 745)
  }

  return { texts, images }
}

function decodePng(dataUrl: string): Uint8Array | null {
  const match = /^data:image\/png;base64,(.+)$/.exec(dataUrl)
  if (!match) return null
  return Uint8Array.from(Buffer.from(match[1], 'base64'))
}

export async function fillOfficialPdf(
  formKey: string,
  answers: Record<string, unknown>,
  signatures: SignatureStamp[],
  officialSsn: string | null = null,
): Promise<Uint8Array> {
  const form = formByKey(formKey)
  if (!form?.blank || form.export !== 'pdf') throw new Error('This form does not export a PDF.')
  const source = await PDFDocument.load(readBlank(form.blank))
  const pageIndexes = form.pages ?? source.getPageIndices()
  const pdf = await PDFDocument.create()
  const copied = await pdf.copyPages(source, pageIndexes)
  copied.forEach((page) => pdf.addPage(page))
  const logoBytes = logoFile()
  if (logoBytes) {
    const logo = await pdf.embedPng(readFileSync(logoBytes))
    for (const page of pdf.getPages()) {
      const { width: pageWidth, height: pageHeight } = page.getSize()
      const box = logoBox(pageWidth, pageHeight)
      page.drawImage(logo, box)
    }
  }
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const { texts, images } = stampsFor(formKey, answers, signatures, officialSsn)
  for (const image of images) {
    const bytes = decodePng(image.dataUrl)
    const page = pdf.getPage(image.page)
    if (!bytes || !page) continue
    try {
      const png = await pdf.embedPng(bytes)
      page.drawImage(png, { x: image.x, y: image.y, width: image.width, height: image.height })
    } catch {
      // A bad image does not block the rest of the form.
    }
  }
  for (const stamp of texts) {
    const page = pdf.getPage(stamp.page)
    if (!page) continue
    let size = stamp.size ?? 10
    const maxWidth = stamp.maxWidth ?? 240
    if (stamp.fitOneLine) {
      while (size > 6 && font.widthOfTextAtSize(stamp.text, size) > maxWidth) size -= 0.5
      page.drawText(stamp.text, { x: stamp.x, y: stamp.y, size, font, color: rgb(0, 0, 0) })
      continue
    }
    const words = stamp.text.split(/\s+/)
    const lines: string[] = []
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
        lines.push(line)
        line = word
      } else {
        line = next
      }
    }
    if (line) lines.push(line)
    lines.slice(0, 4).forEach((row, index) => {
      page.drawText(row, { x: stamp.x, y: stamp.y - index * (size + 2), size, font, color: rgb(0, 0, 0) })
    })
  }
  return pdf.save()
}
