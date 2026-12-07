'use client'

import React, { useMemo, useState } from 'react'
import { EMPTY_RENT_INPUT, rentCalculation, type AssetInput, type RentInput } from '@/lib/housing-forms/calculator'
import { amiAmount, fmrAmount, type LimitArea } from '@/lib/housing-forms/limits'
import { inputStyle } from '@/components/admin/ui'

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export function CalculatorForm({
  initial,
  limits,
  limitsFromDatabase,
  onChange,
}: {
  initial: Record<string, unknown>
  limits: LimitArea[]
  limitsFromDatabase: boolean
  onChange: (answers: Record<string, unknown>) => void
}) {
  const [input, setInput] = useState<RentInput>(() => ({
    ...EMPTY_RENT_INPUT,
    ...numbers(initial),
    assistance: initial.assistance === 'rapid_rehousing' ? 'rapid_rehousing' : initial.assistance === 'homeless_prevention' ? 'homeless_prevention' : EMPTY_RENT_INPUT.assistance,
    standard: initial.standard === 'home_arp_50' ? 'home_arp_50' : 'esg_30',
    elderlyOrDisabled: initial.elderlyOrDisabled === true,
    assets: Array.isArray(initial.assets) ? initial.assets as AssetInput[] : [],
  }))
  const areaKey = String(initial.county_key || 'bernalillo')
  const [countyKey, setCountyKey] = useState(areaKey)
  const area = limits.find((row) => row.key === countyKey) ?? limits.find((row) => row.key === 'bernalillo')
  const result = useMemo(() => rentCalculation(input), [input])

  function update(patch: Partial<RentInput>, county = countyKey) {
    const next = { ...input, ...patch }
    const picked = limits.find((row) => row.key === county)
    if (picked) {
      const band = next.standard === 'home_arp_50' ? 50 : 30
      const size = next.householdSize || 1
      next.amiLimit = amiAmount(picked, size, band) ?? 0
      next.fmr = fmrAmount(picked, next.bedrooms ?? 0) ?? next.fmr
    }
    setInput(next)
    onChange({ ...next, county_key: county, household_size: next.householdSize, client_name: initial.client_name, assets: next.assets })
  }

  return (
    <div data-testid="housing-calculator">
      <p style={{ fontSize: '14px', lineHeight: 1.5, maxWidth: '680px' }}>
        {limitsFromDatabase
          ? 'Limits are the 2026 Housing New Mexico table, including Lea County.'
          : 'The limits table is not loaded in the database yet. These figures are the same 2026 table, including Lea County, kept with the screen so the math still runs.'}
        {area?.note ? ` ${area.note}` : ''}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <label>County
          <select style={inputStyle} value={countyKey} onChange={(event) => { setCountyKey(event.target.value); update({}, event.target.value) }}>
            {limits.map((row) => <option key={row.key} value={row.key}>{row.label}</option>)}
          </select>
        </label>
        <label>Assistance
          <select style={inputStyle} value={input.assistance} onChange={(event) => update({ assistance: event.target.value as RentInput['assistance'] })}>
            <option value="homeless_prevention">Homeless prevention</option>
            <option value="rapid_rehousing">Rapid rehousing</option>
          </select>
        </label>
        <label>Standard
          <select style={inputStyle} value={input.standard} onChange={(event) => update({ standard: event.target.value as RentInput['standard'] })}>
            <option value="esg_30">30% of area median income</option>
            <option value="home_arp_50">HOME-ARP 50%</option>
          </select>
        </label>
        <Field label="Household size" value={input.householdSize ?? 1} onChange={(value) => update({ householdSize: value })} />
        <Field label="Bedrooms" value={input.bedrooms ?? 0} onChange={(value) => update({ bedrooms: value })} />
        <Field label="Annual wages" value={input.wages} onChange={(value) => update({ wages: value })} />
        <Field label="Periodic payments" value={input.periodic} onChange={(value) => update({ periodic: value })} />
        <Field label="Payments in lieu of earnings" value={input.inLieu} onChange={(value) => update({ inLieu: value })} />
        <Field label="Welfare" value={input.welfare} onChange={(value) => update({ welfare: value })} />
        <Field label="Allowances and support" value={input.allowancesIncome} onChange={(value) => update({ allowancesIncome: value })} />
        <Field label="Business income" value={input.business} onChange={(value) => update({ business: value })} />
        <Field label="Armed forces pay" value={input.armedForces} onChange={(value) => update({ armedForces: value })} />
        <Field label="Dependents" value={input.dependents} onChange={(value) => update({ dependents: value })} />
        <Field label="Childcare" value={input.childcare} onChange={(value) => update({ childcare: value })} />
        <Field label="Disability assistance" value={input.disabilityAssistance} onChange={(value) => update({ disabilityAssistance: value })} />
        <Field label="Medical expenses" value={input.medical} onChange={(value) => update({ medical: value })} />
        <Field label="Actual rent" value={input.actualRent} onChange={(value) => update({ actualRent: value })} />
        <Field label="Utility allowance" value={input.utilityAllowance} onChange={(value) => update({ utilityAllowance: value })} />
        <Field label="Unit rent on the lease" value={input.unitRent} onChange={(value) => update({ unitRent: value })} />
        <Field label="Tenant utility allowance" value={input.tenantUtilityAllowance} onChange={(value) => update({ tenantUtilityAllowance: value })} />
      </div>
      <label style={{ display: 'flex', gap: '8px', margin: '12px 0' }}>
        <input type="checkbox" checked={input.elderlyOrDisabled} onChange={(event) => update({ elderlyOrDisabled: event.target.checked })} />
        Head, spouse, or sole member is 62 or older, or disabled ($400 allowance)
      </label>
      <h3 style={{ marginBottom: '8px' }}>Assets</h3>
      {(input.assets.length ? input.assets : [{ faceValue: 0, costToConvert: 0, anticipatedAnnual: 0 }]).map((asset, index) => (
        <div key={index} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px', marginBottom: '8px' }}>
          <input style={inputStyle} placeholder="Household member" value={asset.member ?? ''} onChange={(event) => update({ assets: editAsset(input.assets, index, { member: event.target.value }) })} />
          <input style={inputStyle} placeholder="Description" value={asset.description ?? ''} onChange={(event) => update({ assets: editAsset(input.assets, index, { description: event.target.value }) })} />
          <input style={inputStyle} placeholder="Face value" value={asset.faceValue || ''} onChange={(event) => update({ assets: editAsset(input.assets, index, { faceValue: Number(event.target.value) || 0 }) })} />
          <input style={inputStyle} placeholder="Cost to convert" value={asset.costToConvert || ''} onChange={(event) => update({ assets: editAsset(input.assets, index, { costToConvert: Number(event.target.value) || 0 }) })} />
          <input style={inputStyle} placeholder="Anticipated annual income" value={asset.anticipatedAnnual || ''} onChange={(event) => update({ assets: editAsset(input.assets, index, { anticipatedAnnual: Number(event.target.value) || 0 }) })} />
        </div>
      ))}
      <button type="button" onClick={() => update({ assets: [...input.assets, { faceValue: 0, costToConvert: 0, anticipatedAnnual: 0 }] })} style={{ marginBottom: '16px' }}>Add asset</button>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1px', background: 'rgba(10,10,10,0.08)', border: '1px solid rgba(10,10,10,0.08)' }}>
        <Stat label="Annual gross" value={money.format(result.annualGross)} />
        <Stat label="Monthly adjusted" value={money.format(result.monthlyAdjusted)} />
        <Stat label="Income limit" value={money.format(input.amiLimit)} />
        <Stat label="Meets the income limit" value={result.qualifies === null ? '—' : result.qualifies ? 'Yes' : 'No'} />
        <Stat label="Rent within fair market rent" value={result.rentWithinFmr === null ? '—' : result.rentWithinFmr ? 'Yes' : 'No'} />
        <Stat label="Tenant pays" value={money.format(result.tenantPayment)} />
        <Stat label="Program pays" value={money.format(result.subsidy)} />
        <Stat label="Utility reimbursement" value={money.format(result.utilityReimbursement)} />
      </div>
      <p style={{ fontSize: '13px', color: 'rgba(10,10,10,0.65)' }}>
        Full-time students 18 and older: enter only $480 of their earned income on the wages line, the same instruction as the workbook. Asset income uses the 0.40% passbook rate and counts imputed income only when cash value is over $50,000.
      </p>
    </div>
  )
}

function numbers(initial: Record<string, unknown>): Partial<RentInput> {
  const keys: (keyof RentInput)[] = ['wages', 'periodic', 'inLieu', 'welfare', 'allowancesIncome', 'business', 'armedForces', 'dependents', 'childcare', 'disabilityAssistance', 'medical', 'actualRent', 'utilityAllowance', 'fmr', 'amiLimit', 'unitRent', 'tenantUtilityAllowance', 'householdSize', 'bedrooms']
  const patch: Partial<RentInput> = {}
  for (const key of keys) {
    const raw = initial[key] ?? (key === 'householdSize' ? initial.household_size : undefined)
    const parsed = typeof raw === 'number' ? raw : Number(raw)
    if (Number.isFinite(parsed) && raw !== '' && raw !== undefined && raw !== null) (patch as Record<string, number>)[key] = parsed
  }
  return patch
}

function editAsset(assets: AssetInput[], index: number, patch: Partial<AssetInput>): AssetInput[] {
  const next = assets.length ? [...assets] : [{ faceValue: 0, costToConvert: 0, anticipatedAnnual: 0 }]
  next[index] = { ...next[index], ...patch }
  return next
}

function Field({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label>{label}
      <input style={inputStyle} inputMode="decimal" value={value || ''} onChange={(event) => onChange(Number(event.target.value) || 0)} />
    </label>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div style={{ background: '#fff', padding: '14px 16px' }}><div style={{ fontSize: '11px', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{label}</div><div style={{ fontSize: '22px', fontFamily: '"DM Serif Display", Georgia, serif' }}>{value}</div></div>
}
