// 2026 Housing New Mexico income limits and fair market rents.
// The numbers live in limits-2026.json, copied from the published sheet.
// Lea County is in that sheet, so it is seeded like every other county.

import data from './limits-2026.json'

export type LimitArea = {
  key: string
  label: string
  median: number
  ami30: number[]
  ami50: number[]
  fmr: number[]
  staffEditable: boolean
  note: string
}

export const LIMIT_YEAR = data.limitYear
export const FMR_EFFECTIVE = data.fmrEffective
export const PASSBOOK_RATE = data.passbookRate
export const ASSET_THRESHOLD = data.assetThreshold
export const LIMITS_SOURCE = data.source
export const LIMITS_2026 = data.areas as LimitArea[]

export function limitFor(areaKey: string | null | undefined): LimitArea | undefined {
  if (!areaKey) return undefined
  return LIMITS_2026.find((area) => area.key === areaKey)
}

export function amiAmount(area: LimitArea, householdSize: number, band: 30 | 50): number | null {
  if (!Number.isFinite(householdSize) || householdSize < 1) return null
  const index = Math.min(8, Math.floor(householdSize)) - 1
  const row = band === 30 ? area.ami30 : area.ami50
  return row[index] ?? null
}

export function fmrAmount(area: LimitArea, bedrooms: number): number | null {
  if (!Number.isFinite(bedrooms) || bedrooms < 0) return null
  const index = Math.min(4, Math.floor(bedrooms))
  return area.fmr[index] ?? null
}
