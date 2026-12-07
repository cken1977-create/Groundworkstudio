// On-screen rebuild of the Housing New Mexico income and rent workbook.
// Formulas follow the cells on "Income from Assets Calculation" and
// "ESG or ARP Rent Calculation" / "ARP ONLY! (50% AMI)Rent Calc".
//
// Homeless prevention must be below the limit. Rapid rehousing must be at or
// below it. That matches the notes on the worksheet and the September 2026
// written standards. The HOME-ARP 50% tab uses at or below, as its formula does.

import { ASSET_THRESHOLD, PASSBOOK_RATE } from './limits'

export type AssetInput = {
  member?: string
  description?: string
  assetType?: string
  faceValue: number
  costToConvert: number
  anticipatedAnnual: number
}

export type AssetResult = {
  rows: { cashValue: number; imputed: number }[]
  totalCash: number
  totalImputed: number
  totalAnticipated: number
  imputedCounted: number
  finalAssetIncome: number
}

export type AssistanceKind = 'homeless_prevention' | 'rapid_rehousing'
export type IncomeStandard = 'esg_30' | 'home_arp_50'

export type RentInput = {
  wages: number
  periodic: number
  inLieu: number
  welfare: number
  allowancesIncome: number
  business: number
  armedForces: number
  dependents: number
  elderlyOrDisabled: boolean
  childcare: number
  disabilityAssistance: number
  medical: number
  householdSize?: number
  bedrooms?: number
  actualRent: number
  utilityAllowance: number
  fmr: number
  amiLimit: number
  unitRent: number
  tenantUtilityAllowance: number
  assets: AssetInput[]
  assistance: AssistanceKind
  standard: IncomeStandard
  passbookRate?: number
}

export type RentResult = {
  assets: AssetResult
  annualGross: number
  monthlyGross: number
  dependentAllowance: number
  elderlyAllowance: number
  childcare: number
  medicalTotal: number
  threePercent: number
  medicalDeduction: number
  totalAllowances: number
  annualAdjusted: number
  monthlyAdjusted: number
  grossRent: number
  rentWithinFmr: boolean | null
  thirtyPercent: number
  tenPercent: number
  calculatedTenant: number
  adjustedTenant: number
  tenantPayment: number
  subsidy: number
  utilityReimbursement: number
  belowLimit: boolean | null
  atOrBelowLimit: boolean | null
  qualifies: boolean | null
}

function num(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

function round0(value: number): number {
  return Math.round(value)
}

export function assetIncome(
  assets: AssetInput[],
  rate = PASSBOOK_RATE,
  threshold = ASSET_THRESHOLD,
): AssetResult {
  const rows = assets.map((asset) => {
    const cashValue = num(asset.faceValue) - num(asset.costToConvert)
    const anticipated = num(asset.anticipatedAnnual)
    const imputed = anticipated > 0 ? 0 : cashValue * rate
    return { cashValue, imputed }
  })
  const totalCash = rows.reduce((sum, row) => sum + row.cashValue, 0)
  const totalImputed = rows.reduce((sum, row) => sum + row.imputed, 0)
  const totalAnticipated = assets.reduce((sum, asset) => sum + num(asset.anticipatedAnnual), 0)
  const imputedCounted = totalCash > threshold ? round0(totalImputed) : 0
  const finalAssetIncome = imputedCounted + round0(totalAnticipated)
  return { rows, totalCash, totalImputed, totalAnticipated, imputedCounted, finalAssetIncome }
}

export function rentCalculation(input: RentInput): RentResult {
  const assets = assetIncome(input.assets, input.passbookRate ?? PASSBOOK_RATE)
  const annualGross = round0(
    num(input.wages) +
      num(input.periodic) +
      num(input.inLieu) +
      num(input.welfare) +
      num(input.allowancesIncome) +
      num(input.business) +
      assets.finalAssetIncome +
      num(input.armedForces),
  )
  const monthlyGross = round0(annualGross / 12)
  const dependentAllowance = round0(Math.max(0, Math.floor(num(input.dependents))) * 480)
  const elderlyAllowance = input.elderlyOrDisabled ? 400 : 0
  const childcare = round0(num(input.childcare))
  const medicalTotal = round0(num(input.disabilityAssistance) + num(input.medical))
  const threePercent = round0(annualGross * 0.03)
  const medicalDeduction = medicalTotal > threePercent ? medicalTotal - threePercent : 0
  const totalAllowances = dependentAllowance + elderlyAllowance + childcare + medicalDeduction
  const annualAdjusted = annualGross - totalAllowances < 0 ? 0 : annualGross - totalAllowances
  const monthlyAdjusted = round0(annualAdjusted / 12)
  const actualRent = num(input.actualRent)
  const utilityAllowance = num(input.utilityAllowance)
  const grossRent = actualRent + utilityAllowance
  const fmr = num(input.fmr)
  const rentWithinFmr = grossRent === 0 && actualRent === 0 ? null : grossRent <= fmr
  const thirtyPercent = round0(monthlyAdjusted * 0.3)
  const tenPercent = round0(monthlyGross * 0.1)
  const calculatedTenant = Math.max(thirtyPercent, tenPercent)
  const tenantUtility = num(input.tenantUtilityAllowance)
  const adjustedTenant = calculatedTenant > tenantUtility ? calculatedTenant - tenantUtility : 0
  const unitRent = num(input.unitRent)
  const tenantPayment = unitRent === 0 ? 0 : Math.min(adjustedTenant, unitRent)
  const subsidy = unitRent - tenantPayment
  const utilityReimbursement = calculatedTenant < tenantUtility ? tenantUtility - calculatedTenant : 0
  const limit = num(input.amiLimit)
  const belowLimit = limit > 0 ? annualGross < limit : null
  const atOrBelowLimit = limit > 0 ? annualGross <= limit : null
  const qualifies =
    limit <= 0
      ? null
      : input.standard === 'home_arp_50' || input.assistance === 'rapid_rehousing'
        ? annualGross <= limit
        : annualGross < limit
  return {
    assets,
    annualGross,
    monthlyGross,
    dependentAllowance,
    elderlyAllowance,
    childcare,
    medicalTotal,
    threePercent,
    medicalDeduction,
    totalAllowances,
    annualAdjusted,
    monthlyAdjusted,
    grossRent,
    rentWithinFmr,
    thirtyPercent,
    tenPercent,
    calculatedTenant,
    adjustedTenant,
    tenantPayment,
    subsidy,
    utilityReimbursement,
    belowLimit,
    atOrBelowLimit,
    qualifies,
  }
}

export function rentInputFromAnswers(answers: Record<string, unknown>): RentInput {
  const n = (key: string) => {
    const value = answers[key]
    const parsed = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  const assets = Array.isArray(answers.assets)
    ? answers.assets.filter((row) => row && typeof row === 'object').map((row) => {
        const asset = row as Record<string, unknown>
        const num = (key: string) => {
          const parsed = typeof asset[key] === 'number' ? asset[key] as number : Number(asset[key])
          return Number.isFinite(parsed) ? parsed : 0
        }
        return {
          member: typeof asset.member === 'string' ? asset.member : '',
          description: typeof asset.description === 'string' ? asset.description : '',
          assetType: typeof asset.assetType === 'string' ? asset.assetType : '',
          faceValue: num('faceValue'),
          costToConvert: num('costToConvert'),
          anticipatedAnnual: num('anticipatedAnnual'),
        }
      })
    : []
  return {
    ...EMPTY_RENT_INPUT,
    wages: n('wages'),
    periodic: n('periodic'),
    inLieu: n('inLieu'),
    welfare: n('welfare'),
    allowancesIncome: n('allowancesIncome'),
    business: n('business'),
    armedForces: n('armedForces'),
    dependents: n('dependents'),
    elderlyOrDisabled: answers.elderlyOrDisabled === true,
    childcare: n('childcare'),
    disabilityAssistance: n('disabilityAssistance'),
    medical: n('medical'),
    householdSize: n('household_size') || n('householdSize'),
    bedrooms: n('bedrooms'),
    actualRent: n('actualRent'),
    utilityAllowance: n('utilityAllowance'),
    fmr: n('fmr'),
    amiLimit: n('amiLimit'),
    unitRent: n('unitRent'),
    tenantUtilityAllowance: n('tenantUtilityAllowance'),
    assets,
    assistance: answers.assistance === 'rapid_rehousing' ? 'rapid_rehousing' : 'homeless_prevention',
    standard: answers.standard === 'home_arp_50' ? 'home_arp_50' : 'esg_30',
  }
}

export const EMPTY_RENT_INPUT: RentInput = {
  wages: 0,
  periodic: 0,
  inLieu: 0,
  welfare: 0,
  allowancesIncome: 0,
  business: 0,
  armedForces: 0,
  dependents: 0,
  elderlyOrDisabled: false,
  childcare: 0,
  disabilityAssistance: 0,
  medical: 0,
  actualRent: 0,
  utilityAllowance: 0,
  fmr: 0,
  amiLimit: 0,
  unitRent: 0,
  tenantUtilityAllowance: 0,
  assets: [],
  assistance: 'homeless_prevention',
  standard: 'esg_30',
  householdSize: 1,
  bedrooms: 0,
}
