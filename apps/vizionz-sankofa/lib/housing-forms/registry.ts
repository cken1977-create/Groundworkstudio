// Phase 1 form catalog. Add a Phase 2 form by appending a FormDefinition,
// dropping its blank file in private/housing-nm/blanks, and inserting one
// row in vs_housing_form_templates. FUTURE_FORMS lists the ones not built yet.

export type FieldKind = 'text' | 'textarea' | 'date' | 'money' | 'number' | 'checkbox' | 'radio' | 'select' | 'lines'

export type FieldDef = {
  key: string
  label: string
  kind: FieldKind
  restricted?: boolean
  help?: string
  options?: { value: string; label: string }[]
  columns?: { key: string; label: string }[]
}

export type SignatureSlot = {
  slot: string
  kind: 'client' | 'staff' | 'landlord'
  label: string
}

export type FormDefinition = {
  key: string
  title: string
  summary: string
  blank: string | null
  pages: number[] | null
  export: 'pdf' | 'xlsx'
  signatures: SignatureSlot[]
  sections: { title: string; fields: FieldDef[] }[]
  requiresSsn?: boolean
  special?: 'calculator' | 'checklist'
}

const incomeColumns = [
  { key: 'name', label: 'Name' },
  { key: 'source', label: 'Source' },
  { key: 'amount', label: 'Amount' },
  { key: 'frequency', label: 'Frequency' },
]

const memberColumns = [
  { key: 'name', label: 'Name' },
  { key: 'age', label: 'Age' },
  { key: 'relationship', label: 'Relationship' },
]

const yesNo = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

function staffClient(staffLabel: string): SignatureSlot[] {
  return [
    { slot: 'client', kind: 'client', label: 'Client' },
    { slot: 'staff', kind: 'staff', label: staffLabel },
  ]
}

export const FORMS: FormDefinition[] = [
  {
    key: 'rrhp_application',
    title: 'RR-HP Application',
    summary: 'Household, income, assets, and housing status.',
    blank: 'application.pdf',
    pages: null,
    export: 'pdf',
    signatures: staffClient('Staff'),
    sections: [
      {
        title: 'Household',
        fields: [
          { key: 'head_name', label: 'Name', kind: 'text' },
          { key: 'phone', label: 'Phone', kind: 'text' },
          { key: 'address', label: 'Current address', kind: 'text' },
          { key: 'county', label: 'County', kind: 'text' },
          { key: 'household_size', label: 'Household size', kind: 'number' },
          { key: 'members', label: 'Household members', kind: 'lines', columns: memberColumns },
        ],
      },
      {
        title: 'Income and accounts',
        fields: [
          { key: 'income_lines', label: 'Current income', kind: 'lines', columns: incomeColumns },
          { key: 'asset_checking', label: 'Checking account', kind: 'checkbox' },
          { key: 'asset_savings', label: 'Savings account', kind: 'checkbox' },
          { key: 'asset_retirement', label: 'Retirement account', kind: 'checkbox' },
          { key: 'asset_annuities', label: 'Annuities', kind: 'checkbox' },
        ],
      },
      {
        title: 'Housing status',
        fields: [
          { key: 'literal_shelter', label: 'Sleeping in an emergency shelter or a hotel paid by a nonprofit or government', kind: 'checkbox' },
          { key: 'literal_unsheltered', label: 'Sleeping in a place not meant for habitation', kind: 'checkbox' },
          { key: 'literal_institution', label: 'Leaving an institution after 90 days or less', kind: 'checkbox' },
          { key: 'literal_transitional', label: 'Timing out of transitional housing', kind: 'checkbox' },
          {
            key: 'housing_status_dv',
            label: 'Victim of domestic violence who needs help to leave',
            kind: 'checkbox',
            restricted: true,
            help: 'Restricted. Only the assigned case manager and executives can see this answer.',
          },
          { key: 'literal_youth', label: 'Homeless youth under 25', kind: 'checkbox' },
          { key: 'risk_eviction', label: 'Court-ordered eviction; housing lost within 14 days', kind: 'checkbox' },
          { key: 'risk_hotel', label: 'Leaving a hotel or motel for lack of money', kind: 'checkbox' },
          { key: 'risk_resources', label: 'Lacks the resources and support to get permanent housing', kind: 'checkbox' },
          { key: 'option_1', label: 'Permanent housing option 1', kind: 'text' },
          { key: 'option_1_date', label: 'Option 1 date', kind: 'date' },
          { key: 'option_2', label: 'Permanent housing option 2', kind: 'text' },
          { key: 'option_2_date', label: 'Option 2 date', kind: 'date' },
          { key: 'option_3', label: 'Permanent housing option 3', kind: 'text' },
          { key: 'option_3_date', label: 'Option 3 date', kind: 'date' },
          { key: 'achievable', label: 'Achievable within 1 to 11 months?', kind: 'radio', options: yesNo },
        ],
      },
    ],
  },
  {
    key: 'cert_homeless_shelter',
    title: 'Homelessness certification — emergency shelter',
    summary: 'Category certification for emergency shelter.',
    blank: 'eligibility.pdf',
    pages: [0, 1],
    export: 'pdf',
    signatures: [{ slot: 'staff', kind: 'staff', label: 'Intake staff' }],
    sections: [
      {
        title: 'Certification',
        fields: [
          { key: 'head_name', label: 'Household name', kind: 'text' },
          { key: 'form_date', label: 'Date', kind: 'date' },
          { key: 'category', label: 'Category', kind: 'radio', options: [
            { value: 'literal', label: 'Category 1 — literally homeless' },
            { value: 'imminent', label: 'Category 2 — imminent risk' },
            { value: 'fleeing', label: 'Category 4 — fleeing domestic violence' },
          ] },
          { key: 'documentation', label: 'Documentation obtained', kind: 'textarea' },
          { key: 'staff_name', label: 'Intake staff name', kind: 'text' },
        ],
      },
    ],
  },
  {
    key: 'cert_homeless_rrhp',
    title: 'Homelessness certification — rapid rehousing / prevention',
    summary: 'Category and at-risk factors for this program.',
    blank: 'eligibility.pdf',
    pages: [2, 3, 4],
    export: 'pdf',
    signatures: [{ slot: 'staff', kind: 'staff', label: 'Intake staff' }],
    sections: [
      {
        title: 'Certification',
        fields: [
          { key: 'head_name', label: 'Household name', kind: 'text' },
          { key: 'form_date', label: 'Date', kind: 'date' },
          { key: 'category', label: 'Eligibility category', kind: 'radio', options: [
            { value: 'literal', label: 'Literally homeless (rapid rehousing)' },
            { value: 'imminent', label: 'Imminent risk (homelessness prevention)' },
            { value: 'fleeing', label: 'Fleeing domestic violence' },
            { value: 'at_risk_1', label: 'At risk — income and resources, plus a risk factor' },
            { value: 'at_risk_2', label: 'Unaccompanied children and youth' },
            { value: 'at_risk_3', label: 'Families with children and youth' },
          ] },
          { key: 'risk_factor', label: 'At-risk factor, if that category applies', kind: 'select', options: [
            { value: '', label: 'Not applicable' },
            { value: '1', label: 'Risk 1 — moved 2 or more times in 60 days' },
            { value: '2', label: 'Risk 2 — living in someone else’s home' },
            { value: '3', label: 'Risk 3 — housing loss within 21 days' },
            { value: '4', label: 'Risk 4 — hotel or motel not paid by a program' },
            { value: '5', label: 'Risk 5 — severely overcrowded' },
            { value: '6', label: 'Risk 6 — exiting an institution or system of care' },
            { value: '7', label: 'Risk 7 — other housing instability' },
          ] },
          { key: 'documentation', label: 'Documentation obtained and attached', kind: 'textarea' },
          { key: 'third_party_efforts', label: 'Efforts to get third-party certification', kind: 'textarea' },
          { key: 'staff_name', label: 'Intake staff name', kind: 'text' },
        ],
      },
    ],
  },
  {
    key: 'self_certification',
    title: 'ESG self-certification',
    summary: 'Used only when other verification cannot be obtained.',
    blank: 'eligibility.pdf',
    pages: [5],
    export: 'pdf',
    signatures: staffClient('Intake staff'),
    sections: [
      {
        title: 'Applicant',
        fields: [
          { key: 'form_date', label: 'Date', kind: 'date' },
          { key: 'head_name', label: 'Head of household', kind: 'text' },
          { key: 'unit_address', label: 'Unit address', kind: 'text' },
          { key: 'phone', label: 'Telephone', kind: 'text' },
          { key: 'email', label: 'Email', kind: 'text' },
          { key: 'cert_resources', label: 'Lack of resources or support, and no later residence', kind: 'checkbox' },
          { key: 'self_cert_fleeing_dv', label: 'Fleeing domestic violence', kind: 'checkbox', restricted: true },
          { key: 'cert_street', label: 'Living on the street or in shelter', kind: 'checkbox' },
          { key: 'cert_institution', label: 'Exiting an institution', kind: 'checkbox' },
          { key: 'cert_other', label: 'Other', kind: 'text' },
        ],
      },
    ],
  },
  {
    key: 'declaration_no_income',
    title: 'Declaration of no income',
    summary: 'Both pages. The Social Security number stays in the protected record and is added on export only.',
    blank: 'eligibility.pdf',
    pages: [6, 7],
    export: 'pdf',
    requiresSsn: true,
    signatures: [
      { slot: 'client', kind: 'client', label: 'Applicant' },
      { slot: 'staff', kind: 'staff', label: 'Agency representative' },
    ],
    sections: [
      {
        title: 'Declaration',
        fields: [
          { key: 'head_name', label: 'Name', kind: 'text' },
          { key: 'obtained_income', label: 'Have you obtained any income?', kind: 'radio', options: yesNo },
          { key: 'bills_help', label: 'Is anyone paying bills for you?', kind: 'radio', options: yesNo },
          { key: 'bills_who', label: 'If yes, who?', kind: 'text' },
          { key: 'pay_food', label: 'How do you pay for food?', kind: 'text' },
          { key: 'pay_utilities', label: 'Do you pay utilities?', kind: 'radio', options: yesNo },
          { key: 'utilities_how', label: 'If yes, how?', kind: 'text' },
          { key: 'pay_transport', label: 'Do you pay for transportation?', kind: 'radio', options: yesNo },
          { key: 'ride_bus', label: 'Do you ride the bus?', kind: 'radio', options: yesNo },
          { key: 'bus_how', label: 'How?', kind: 'text' },
          { key: 'own_vehicle', label: 'Do you own a motor vehicle?', kind: 'radio', options: yesNo },
          { key: 'vehicle_payments', label: 'Do you make monthly payments?', kind: 'radio', options: yesNo },
          { key: 'car_insurance', label: 'Do you have car insurance?', kind: 'radio', options: yesNo },
          { key: 'buy_gas', label: 'How do you buy gas?', kind: 'text' },
          { key: 'credit', label: 'Do you have credit cards, credit lines, or loans?', kind: 'radio', options: yesNo },
          { key: 'credit_payments', label: 'Monthly payments?', kind: 'radio', options: yesNo },
          { key: 'credit_how', label: 'How do you make payments?', kind: 'text' },
          { key: 'own_phone', label: 'Do you own a phone?', kind: 'radio', options: yesNo },
          { key: 'phone_how', label: 'How do you pay the bill?', kind: 'text' },
        ],
      },
    ],
  },
  {
    key: 'self_declaration_income',
    title: 'Self-declaration of income',
    summary: 'Income the household receives, or a certification of no income, plus the staff attempt at third-party verification.',
    blank: 'self-declaration-income.pdf',
    pages: null,
    export: 'pdf',
    signatures: staffClient('Staff'),
    sections: [
      {
        title: 'Income',
        fields: [
          { key: 'head_name', label: 'Applicant name', kind: 'text' },
          { key: 'has_income', label: 'Does the household receive income?', kind: 'radio', options: yesNo },
          { key: 'income_lines', label: 'Income sources', kind: 'lines', columns: incomeColumns },
          { key: 'third_party_efforts', label: 'Attempt to get third-party verification', kind: 'textarea' },
        ],
      },
    ],
  },
  {
    key: 'self_declaration_housing',
    title: 'Self-declaration of housing status',
    summary: 'One category, certified by the applicant and staff.',
    blank: 'self-declaration-housing.pdf',
    pages: null,
    export: 'pdf',
    signatures: staffClient('Staff'),
    sections: [
      {
        title: 'Status',
        fields: [
          { key: 'head_name', label: 'Applicant name', kind: 'text' },
          { key: 'household_kind', label: 'Household', kind: 'radio', options: [
            { value: 'no_dependents', label: 'Without dependent children (one form per adult)' },
            { value: 'with_dependents', label: 'With dependent children (one form for the household)' },
          ] },
          { key: 'household_size', label: 'Number of persons', kind: 'number' },
          { key: 'status', label: 'Current status', kind: 'radio', options: [
            { value: 'street', label: 'Homeless and living on the street' },
            { value: 'eviction', label: 'Being evicted and must leave within the stated days' },
          ] },
          { key: 'fleeing_dv', label: 'Fleeing domestic violence', kind: 'checkbox', restricted: true },
          { key: 'eviction_days', label: 'Days until the household must leave', kind: 'number' },
          { key: 'third_party_efforts', label: 'Attempt to get third-party verification', kind: 'textarea' },
        ],
      },
    ],
  },
  {
    key: 'zero_income',
    title: 'Certification of zero income',
    summary: 'The applicant certifies no income from any listed source.',
    blank: 'zero-income.pdf',
    pages: null,
    export: 'pdf',
    signatures: [
      { slot: 'client', kind: 'client', label: 'Applicant' },
      { slot: 'staff', kind: 'staff', label: 'Case manager' },
    ],
    sections: [
      {
        title: 'Certification',
        fields: [
          { key: 'head_name', label: 'Printed name of applicant', kind: 'text' },
          { key: 'rent_funds', label: 'Source of funds for rent payments', kind: 'textarea' },
          { key: 'case_manager_name', label: 'Printed name of case manager', kind: 'text' },
        ],
      },
    ],
  },
  {
    key: 'zero_assets',
    title: 'Certification of zero assets',
    summary: 'The applicant certifies they hold none of the listed assets.',
    blank: 'zero-assets.pdf',
    pages: null,
    export: 'pdf',
    signatures: [
      { slot: 'client', kind: 'client', label: 'Applicant' },
      { slot: 'staff', kind: 'staff', label: 'Case manager' },
    ],
    sections: [
      {
        title: 'Certification',
        fields: [
          { key: 'head_name', label: 'Printed name of applicant', kind: 'text' },
          { key: 'case_manager_name', label: 'Printed name of case manager', kind: 'text' },
        ],
      },
    ],
  },
  {
    key: 'duplication_of_benefits',
    title: 'Duplication of benefits',
    summary: 'Client and landlord certify no other subsidy for this housing.',
    blank: 'duplication-of-benefits.pdf',
    pages: null,
    export: 'pdf',
    signatures: [
      { slot: 'landlord', kind: 'landlord', label: 'Property owner or landlord' },
      { slot: 'client', kind: 'client', label: 'Client' },
      { slot: 'client_2', kind: 'client', label: 'Second client' },
    ],
    sections: [
      {
        title: 'Household and unit',
        fields: [
          { key: 'client_name', label: 'Client', kind: 'text' },
          { key: 'client_2_name', label: 'Second client', kind: 'text' },
          { key: 'client_address', label: 'Address', kind: 'text' },
          { key: 'landlord_name', label: 'Property owner or landlord', kind: 'text' },
        ],
      },
    ],
  },
  {
    key: 'housing_stability_plan',
    title: 'Housing stability plan',
    summary: 'Budget, barriers, goals, and monthly follow-up.',
    blank: 'housing-stability-plan.pdf',
    pages: null,
    export: 'pdf',
    signatures: [
      { slot: 'client', kind: 'client', label: 'Participant' },
      { slot: 'staff', kind: 'staff', label: 'Case manager' },
    ],
    sections: [
      {
        title: 'Budget',
        fields: [
          { key: 'head_name', label: 'Applicant name', kind: 'text' },
          { key: 'plan_date', label: 'Date', kind: 'date' },
          { key: 'monthly_income', label: 'Total monthly income', kind: 'money' },
          { key: 'expense_rent', label: 'Rent', kind: 'money' },
          { key: 'expense_gas', label: 'Gas', kind: 'money' },
          { key: 'expense_electric', label: 'Electric', kind: 'money' },
          { key: 'expense_water', label: 'Water, sewer, trash', kind: 'money' },
          { key: 'expense_phone', label: 'Phone', kind: 'money' },
          { key: 'expense_internet', label: 'TV / internet', kind: 'money' },
          { key: 'expense_groceries', label: 'Groceries', kind: 'money' },
          { key: 'expense_childcare', label: 'Childcare', kind: 'money' },
          { key: 'expense_transport', label: 'Transportation', kind: 'money' },
          { key: 'expense_car', label: 'Car payment', kind: 'money' },
          { key: 'expense_insurance', label: 'Car insurance', kind: 'money' },
          { key: 'expense_medical', label: 'Medical', kind: 'money' },
          { key: 'expense_other', label: 'Other expenses', kind: 'money' },
          { key: 'prevented_saving', label: 'What has prevented saving?', kind: 'textarea' },
          { key: 'helped_saving', label: 'What has helped saving?', kind: 'textarea' },
          { key: 'maintain_budget', label: 'How will you keep the budget and the housing?', kind: 'textarea' },
        ],
      },
      {
        title: 'Goals and follow-up',
        fields: [
          { key: 'barriers', label: 'Barriers to housing stability', kind: 'textarea' },
          { key: 'emergency_goal', label: 'Emergency or transitional housing goal', kind: 'textarea' },
          { key: 'permanent_goal', label: 'Permanent housing goal', kind: 'textarea' },
          { key: 'steps', label: 'Steps', kind: 'lines', columns: [
            { key: 'step', label: 'Step' },
            { key: 'who', label: 'Who' },
            { key: 'due', label: 'Date' },
          ] },
          { key: 'followups', label: 'Monthly follow-up', kind: 'lines', columns: [
            { key: 'date', label: 'Date' },
            { key: 'step', label: 'Step completed' },
            { key: 'comments', label: 'Comments' },
          ] },
        ],
      },
    ],
  },
  {
    key: 'income_rent_calculator',
    title: 'Income and rent calculation',
    summary: 'The workbook, rebuilt as a screen, using the 2026 limits.',
    blank: 'income-rent-calculation.xlsx',
    pages: null,
    export: 'xlsx',
    special: 'calculator',
    signatures: [{ slot: 'staff', kind: 'staff', label: 'Staff' }],
    sections: [],
  },
  {
    key: 'rental_assistance_agreement',
    title: 'Rental assistance agreement',
    summary: 'Current agreement between the owner, the tenant, and the agency.',
    blank: 'rental-assistance-agreement.pdf',
    pages: null,
    export: 'pdf',
    signatures: [
      { slot: 'owner', kind: 'landlord', label: 'Owner or landlord' },
      { slot: 'tenant', kind: 'client', label: 'Tenant' },
      { slot: 'agency', kind: 'staff', label: 'Agency representative' },
    ],
    sections: [
      {
        title: 'Parties',
        fields: [
          { key: 'payee_name', label: 'Name of payee', kind: 'text' },
          { key: 'payee_address', label: 'Owner address', kind: 'text' },
          { key: 'payee_city_state_zip', label: 'Owner city, state, zip', kind: 'text' },
          { key: 'payee_phone', label: 'Owner phone', kind: 'text' },
          { key: 'payee_contact', label: 'Owner contact', kind: 'text' },
          { key: 'tenant_names', label: 'Tenant names', kind: 'text' },
          { key: 'tenant_address', label: 'Unit address', kind: 'text' },
          { key: 'tenant_city_state_zip', label: 'Unit city, state, zip', kind: 'text' },
          { key: 'tenant_phone', label: 'Tenant phone', kind: 'text' },
          { key: 'agency_name', label: 'Agency', kind: 'text' },
          { key: 'agency_address', label: 'Agency address', kind: 'text' },
          { key: 'agency_city_state_zip', label: 'Agency city, state, zip', kind: 'text' },
          { key: 'agency_phone', label: 'Agency phone', kind: 'text' },
          { key: 'agency_contact', label: 'Agency contact', kind: 'text' },
        ],
      },
      {
        title: 'Amounts',
        fields: [
          { key: 'begin_date', label: 'Agreement begins', kind: 'date' },
          { key: 'end_date', label: 'Agreement ends', kind: 'date' },
          { key: 'arrears_total', label: 'Total owed, first payment (arrears)', kind: 'money' },
          { key: 'arrears_months', label: 'Months covered by arrears', kind: 'text' },
          { key: 'rent_this_month', label: 'Rent owed this month', kind: 'money' },
          { key: 'rent_past', label: 'Rent owed, past months', kind: 'money' },
          { key: 'late_utilities', label: 'Late utilities', kind: 'money' },
          { key: 'monthly_payment', label: 'Monthly payment total', kind: 'money' },
          { key: 'tenant_portion', label: 'Tenant portion', kind: 'money' },
          { key: 'agency_portion', label: 'Agency portion', kind: 'money' },
          { key: 'utilities', label: 'Utilities', kind: 'money' },
          { key: 'security_deposit', label: 'Security deposit', kind: 'money' },
          { key: 'due_day', label: 'Pay by this due date', kind: 'text' },
          { key: 'landlord_name', label: 'Landlord name (kept for later forms)', kind: 'text' },
          { key: 'unit_address', label: 'Unit address (kept for later forms)', kind: 'text' },
          { key: 'bedrooms', label: 'Bedrooms', kind: 'number' },
          { key: 'contract_rent', label: 'Contract rent', kind: 'money' },
        ],
      },
    ],
  },
  {
    key: 'client_file_checklist',
    title: 'Client file checklist',
    summary: 'Live done and missing list, with recertification flags.',
    blank: 'client-file-checklist.pdf',
    pages: null,
    export: 'pdf',
    special: 'checklist',
    signatures: [{ slot: 'staff', kind: 'staff', label: 'Staff who prepared the file' }],
    sections: [],
  },
]

export const FUTURE_FORMS: { key: string; title: string; phase: 2; restricted?: boolean }[] = [
  { key: 'lease_review', title: 'Lease Review Checklist', phase: 2 },
  { key: 'habitability', title: 'Habitability Standards Checklist', phase: 2 },
  { key: 'rent_reasonableness', title: 'Rent Reasonableness Checklist', phase: 2 },
  { key: 'lead_screening', title: 'Lead Screening Worksheet', phase: 2 },
  { key: 'lead_disclosure', title: 'Lead-Based Paint Disclosure', phase: 2 },
  { key: 'lead_visual', title: 'Lead-Based Paint Visual Assessment', phase: 2 },
  { key: 'vawa_notice', title: 'Notice of Occupancy Rights', phase: 2 },
  { key: 'vawa_certification', title: 'Certification of domestic violence', phase: 2, restricted: true },
]

const byKey = new Map(FORMS.map((form) => [form.key, form]))

export function formByKey(key: string): FormDefinition | undefined {
  return byKey.get(key)
}

export function isOpenableForm(key: string): boolean {
  return byKey.has(key)
}

export function restrictedKeys(form: FormDefinition): string[] {
  return form.sections.flatMap((section) => section.fields.filter((field) => field.restricted).map((field) => field.key))
}

// Every signature slot on a form is required. Duplication of benefits needs the
// landlord plus both client signatures, matching the paper form's two client lines.
export function requiredSignatureSlots(form: FormDefinition): string[] {
  return form.signatures.map((slot) => slot.slot)
}
