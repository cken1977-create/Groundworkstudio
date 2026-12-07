// Fill the official income and rent workbook with the on-screen result.
// Calculated cells are written as values so the file shows the same numbers
// the screen showed, even before a spreadsheet app recalculates.

import { readFileSync } from 'node:fs'
import * as XLSX from 'xlsx'
import type { RentInput, RentResult } from './calculator'
import { blankDirectory } from './pdf'

type Cell = { sheet: string; cell: string; value: string | number }

export function workbookCells(input: RentInput, result: RentResult, clientName: string, asOf: string): Cell[] {
  const sheet = input.standard === 'home_arp_50' ? 'ARP ONLY! (50% AMI)Rent Calc' : 'ESG or ARP Rent Calculation'
  const assetSheet = 'Income from Assets Calculation'
  const cells: Cell[] = [
    { sheet: assetSheet, cell: 'A7', value: clientName },
    { sheet: assetSheet, cell: 'F7', value: asOf },
    { sheet, cell: 'A7', value: clientName },
    { sheet, cell: 'E7', value: asOf },
    { sheet, cell: 'G16', value: input.wages },
    { sheet, cell: 'G21', value: input.periodic },
    { sheet, cell: 'G24', value: input.inLieu },
    { sheet, cell: 'G26', value: input.welfare },
    { sheet, cell: 'G29', value: input.allowancesIncome },
    { sheet, cell: 'G32', value: input.business },
    { sheet, cell: 'G34', value: result.assets.finalAssetIncome },
    { sheet, cell: 'G39', value: input.armedForces },
    { sheet, cell: 'G41', value: result.annualGross },
    { sheet, cell: 'G43', value: result.monthlyGross },
    { sheet, cell: 'E49', value: input.dependents },
    { sheet, cell: 'G49', value: result.dependentAllowance },
    { sheet, cell: 'G53', value: result.elderlyAllowance },
    { sheet, cell: 'G57', value: result.childcare },
    { sheet, cell: 'G69', value: input.disabilityAssistance },
    { sheet, cell: 'G76', value: input.medical },
    { sheet, cell: 'G80', value: result.medicalTotal },
    { sheet, cell: 'G82', value: result.threePercent },
    { sheet, cell: 'G84', value: result.medicalDeduction },
    { sheet, cell: 'G94', value: result.totalAllowances },
    { sheet, cell: 'G96', value: result.annualAdjusted },
    { sheet, cell: 'G99', value: result.monthlyAdjusted },
    { sheet, cell: 'G104', value: input.fmr },
    { sheet, cell: 'G106', value: input.actualRent },
    { sheet, cell: 'G108', value: input.utilityAllowance },
    { sheet, cell: 'G110', value: result.grossRent },
    { sheet, cell: 'G113', value: result.rentWithinFmr === null ? '' : result.rentWithinFmr ? 'YES' : 'NO' },
    { sheet, cell: 'G119', value: input.householdSize ?? 0 },
    { sheet, cell: 'G123', value: input.amiLimit },
    { sheet, cell: 'G125', value: result.qualifies === null ? '' : result.qualifies ? 'yes' : 'no' },
    { sheet, cell: 'G134', value: result.thirtyPercent },
    { sheet, cell: 'G136', value: result.tenPercent },
    { sheet, cell: 'G138', value: result.calculatedTenant },
    { sheet, cell: 'G140', value: input.tenantUtilityAllowance },
    { sheet, cell: 'G144', value: result.adjustedTenant },
    { sheet, cell: 'G146', value: input.unitRent },
    { sheet, cell: 'G148', value: result.tenantPayment },
    { sheet, cell: 'G153', value: result.subsidy },
    { sheet, cell: 'G156', value: result.utilityReimbursement },
    { sheet: assetSheet, cell: 'H23', value: result.assets.totalCash },
    { sheet: assetSheet, cell: 'J27', value: result.assets.totalAnticipated },
    { sheet: assetSheet, cell: 'J32', value: input.passbookRate ?? 0.004 },
    { sheet: assetSheet, cell: 'J34', value: result.assets.imputedCounted },
    { sheet: assetSheet, cell: 'J36', value: Math.round(result.assets.totalAnticipated) },
    { sheet: assetSheet, cell: 'J38', value: result.assets.finalAssetIncome },
  ]
  input.assets.slice(0, 10).forEach((asset, index) => {
    const row = 12 + index
    const computed = result.assets.rows[index]
    cells.push(
      { sheet: assetSheet, cell: `B${row}`, value: asset.member ?? '' },
      { sheet: assetSheet, cell: `D${row}`, value: asset.description ?? '' },
      { sheet: assetSheet, cell: `E${row}`, value: asset.assetType ?? '' },
      { sheet: assetSheet, cell: `F${row}`, value: asset.faceValue },
      { sheet: assetSheet, cell: `G${row}`, value: asset.costToConvert },
      { sheet: assetSheet, cell: `H${row}`, value: computed?.cashValue ?? 0 },
      { sheet: assetSheet, cell: `J${row}`, value: asset.anticipatedAnnual },
    )
  })
  return cells
}

export function fillOfficialWorkbook(input: RentInput, result: RentResult, clientName: string, asOf: string): Buffer {
  const workbook = XLSX.read(readFileSync(`${blankDirectory()}/income-rent-calculation.xlsx`), { type: 'buffer' })
  for (const cell of workbookCells(input, result, clientName, asOf)) {
    const sheet = workbook.Sheets[cell.sheet]
    if (!sheet) continue
    sheet[cell.cell] = typeof cell.value === 'number'
      ? { t: 'n', v: cell.value }
      : { t: 's', v: cell.value }
  }
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}
