/**
 * Phase 5b: the "runtime config" settings file for moving a site to the client's own accounts.
 * Pure: no env reads, no network. It lists setting NAMES and what each is for, plus the site's
 * public facts (address, domain records, which project serves it). It never carries a value,
 * token, key or password (R11): the person setting up the client's accounts adds the values
 * there, from the client's own accounts.
 */
export type RuntimeSetting = {
  name: string
  /** Where the value lives: the client's hosting project or their database project. */
  where: 'hosting' | 'database'
  required: boolean
  /** Secret values are never shown, copied or sent by Yakini; they are created in the client's account. */
  secret: boolean
  purpose: string
}

/** Every setting the single-site runtime reads. Names only. */
export const RUNTIME_SETTINGS: readonly RuntimeSetting[] = [
  { name: 'SITE_ID', where: 'hosting', required: true, secret: false, purpose: 'Which site this deployment serves (the siteId in this file).' },
  { name: 'NEXT_PUBLIC_SUPABASE_URL', where: 'hosting', required: true, secret: false, purpose: 'Address of the client’s own database project.' },
  { name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', where: 'hosting', required: true, secret: false, purpose: 'Public key of the client’s database project (safe in the browser; RLS protects data).' },
  { name: 'SUPABASE_SERVICE_ROLE_KEY', where: 'hosting', required: true, secret: true, purpose: 'Server key of the client’s database project, for form intake and visit counts. Server only.' },
  { name: 'RUNTIME_LINK_SECRET', where: 'hosting', required: true, secret: true, purpose: 'Shared secret for publish updates from the studio. Created fresh at hand-off; stored encrypted on the studio side.' },
  { name: 'IP_HASH_PEPPER', where: 'hosting', required: true, secret: true, purpose: 'Long random string for privacy-safe rate limits and visit counts. Generate a new one.' },
  { name: 'RESEND_API_KEY', where: 'hosting', required: false, secret: true, purpose: 'Sends the owner their own form alerts. Without it, form entries are still saved.' },
  { name: 'EMAIL_FROM', where: 'hosting', required: false, secret: false, purpose: 'Sender address for the owner’s form alerts.' },
  { name: 'NEXT_PUBLIC_SENTRY_DSN', where: 'hosting', required: false, secret: false, purpose: 'Error reports for Yakini as operator. Optional.' },
  { name: 'CRON_SECRET', where: 'hosting', required: false, secret: true, purpose: 'Protects the nightly clean-up job. Generate a new one.' },
] as const

export type RuntimeConfigInput = {
  siteId: string
  slug: string
  publishedNumber: number | null
  freeAddress: string | null
  domains: { hostname: string; status: string; isPrimary: boolean; records: { type: string; host: string; value: string }[] }[]
  link: { servedBy: 'yakini' | 'client_account'; hostingTeamRef: string | null; hostingProjectRef: string | null; databaseProjectRef: string | null }
  generatedAt: Date
}

export function buildRuntimeConfig(i: RuntimeConfigInput) {
  return {
    format: 'yakini.runtime-config/1',
    note: 'Setting names only. No values, keys, tokens or passwords are included; add them in the client’s own accounts.',
    generatedAt: i.generatedAt.toISOString(),
    site: { siteId: i.siteId, slug: i.slug, publishedVersion: i.publishedNumber, freeAddress: i.freeAddress },
    servedBy: {
      mode: i.link.servedBy,
      hostingTeam: i.link.hostingTeamRef, hostingProject: i.link.hostingProjectRef, databaseProject: i.link.databaseProjectRef,
    },
    domains: i.domains.map((d) => ({ hostname: d.hostname, status: d.status, main: d.isPrimary, records: d.records })),
    settings: RUNTIME_SETTINGS.map((s) => ({ name: s.name, where: s.where, required: s.required, secret: s.secret, purpose: s.purpose })),
    steps: [
      'Create the hosting project and database project in the client’s name; add Yakini as a member of both.',
      'Apply the Builder site database setup to the client’s database project.',
      'Add every required setting above to the hosting project, with values from the client’s accounts.',
      'Deploy the site runtime with SITE_ID set, then check it on its project address.',
      'Move the domain during an agreed window: remove it from the studio project, add it to the client’s project.',
      'Record the client project in the studio (Move to my accounts → operator section).',
    ],
  }
}
