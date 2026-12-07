// Operations home calculations. Dates use America/Denver, the same clock as the rest of the portal.

import { VS_TIME_ZONE, todayInMountain } from '@/lib/format/datetime'
import { checklistView, recertFlag, type AssistanceKind, type ItemMark } from '@/lib/housing-forms/checklist'
import { canWriteHousing, type HousingRole } from '@/lib/housing-forms/access'

export const STALE_INTAKE_DAYS = 14

export const OPEN_INTAKE_STATUSES = ['new', 'contacted', 'in_progress'] as const

const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

export type LiveCount = { kind: 'live'; value: number } | { kind: 'soon' }

export type CountyCounts = { kind: 'live'; bernalillo: number; lea: number } | { kind: 'soon' }

/** Monday 00:00 Mountain time for the week that contains `now`. */
export function mountainWeekStart(now: Date = new Date()): Date {
  const today = todayInMountain(now)
  const [year, month, day] = today.split('-').map(Number)
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: VS_TIME_ZONE,
    weekday: 'short',
  }).format(new Date(Date.UTC(year, month - 1, day, 18)))
  const sinceMonday = (WEEKDAY[weekday] + 6) % 7
  const monday = new Date(Date.UTC(year, month - 1, day - sinceMonday))
  return mountainMidnight(monday.toISOString().slice(0, 10))
}

export function mountainMidnight(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  for (const hour of [6, 7]) {
    const candidate = new Date(Date.UTC(year, month - 1, day, hour, 0, 0))
    const shown = new Intl.DateTimeFormat('en-CA', {
      timeZone: VS_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(candidate)
    if (shown.startsWith(isoDate) && shown.includes('00:00')) return candidate
  }
  return new Date(Date.UTC(year, month - 1, day, 7, 0, 0))
}

export function isOpenIntake(status: string): boolean {
  return (OPEN_INTAKE_STATUSES as readonly string[]).includes(status)
}

export function isStaleIntake(status: string, updatedAt: string, now: Date = new Date()): boolean {
  if (!isOpenIntake(status)) return false
  const then = new Date(updatedAt).getTime()
  if (Number.isNaN(then)) return false
  return now.getTime() - then >= STALE_INTAKE_DAYS * 24 * 60 * 60 * 1000
}

export function actorLabel(email: string | null | undefined): string {
  const value = (email ?? '').trim()
  if (!value) return 'Someone'
  if (value.startsWith('system:')) return 'System'
  const at = value.indexOf('@')
  return at > 0 ? value.slice(0, at) : value
}

const ACTION_WORD: Record<string, string> = {
  INSERT: 'added',
  UPDATE: 'updated',
  DELETE: 'removed',
  VIEW: 'opened',
  EXPORT: 'exported',
  REVEAL_SENSITIVE: 'revealed a protected field on',
  INTELLIGENCE_QUERY: 'asked about',
  LOGIN: 'signed in to',
  ROLE_CHANGE: 'changed a role on',
}

const TABLE_LABEL: Record<string, string> = {
  participants: 'a client record',
  case_notes: 'a case note',
  services_delivered: 'a service',
  participant_documents: 'a client document',
  intake_requests: 'an intake',
  vs_housing_forms: 'a housing form',
  vs_housing_signatures: 'a signature',
  vs_housing_cases: 'a housing file',
  vs_housing_checklist_marks: 'a checklist mark',
  vs_audit_log: 'the activity log',
}

export function activityPhrase(action: string, tableName: string): string {
  const verb = ACTION_WORD[action.toUpperCase()] ?? action.toLowerCase().replaceAll('_', ' ')
  const noun = TABLE_LABEL[tableName] ?? tableName.replace(/^vs_/, '').replaceAll('_', ' ')
  return `${verb} ${noun}`
}

export type AttentionLine = { key: string; label: string; href: string }

export function missingChecklistLines(input: {
  cases: {
    id: string
    participantId: string
    participantName: string
    assistance: AssistanceKind | null
    startedOn: string | null
  }[]
  formsByCase: Record<string, Record<string, 'missing' | 'draft' | 'signed'>>
  marksByCase: Record<string, Record<string, ItemMark>>
  signedOnByCase: Record<string, string[]>
  asOf: string
}): AttentionLine[] {
  const lines: AttentionLine[] = []
  for (const housingCase of input.cases) {
    const flag = recertFlag({
      assistance: housingCase.assistance,
      startedOn: housingCase.startedOn,
      signedOn: input.signedOnByCase[housingCase.id] ?? [],
      asOf: input.asOf,
    })
    const rows = checklistView({
      marks: input.marksByCase[housingCase.id] ?? {},
      forms: input.formsByCase[housingCase.id] ?? {},
      recert: flag,
    })
    for (const row of rows) {
      if (row.state !== 'missing' && row.state !== 'overdue') continue
      if (row.item.optional && row.state === 'missing') continue
      lines.push({
        key: `${housingCase.id}:${row.item.key}`,
        label: `${housingCase.participantName} — ${row.item.label}`,
        href: `/admin/participants/${housingCase.participantId}?tab=forms`,
      })
    }
  }
  return lines
}

export function canEditDashboard(role: HousingRole): boolean {
  return canWriteHousing(role, true)
}
