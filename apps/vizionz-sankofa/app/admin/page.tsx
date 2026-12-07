// VIZIONZ SANKOFA · /admin
// Operations home. Numbers come from the database. A card says "Coming soon"
// when that count is not tracked yet.

import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import {
  requireOperatorOrEmployee,
  touchLastActive,
  getOperatorDisplayName,
  getAccessRole,
} from '@/lib/supabase/auth'
import { createClient } from '@/lib/supabase/server'
import { AskBar } from '@/components/admin/AskBar'
import { MyDay } from '@/components/admin/MyDay'
import { StageSummary } from '@/components/admin/StageSummary'
import { NeedsAttention } from '@/components/admin/crm/NeedsAttention'
import { OperationsHome } from '@/components/admin/dashboard/OperationsHome'
import { sectionsForRole } from '@/lib/admin-nav/sections'
import { canEditDashboard } from '@/lib/dashboard/home'
import { loadDashboard } from '@/lib/dashboard/load'

export const dynamic = 'force-dynamic'

type Surface = {
  href: string
  kicker: string
  title: string
  description: string
}

export default async function AdminLandingPage() {
  const user = await requireOperatorOrEmployee()
  void touchLastActive(user.id)

  const supabase = await createClient()
  const accessRole = getAccessRole(user)
  const voiceSettings = {
    wakePhraseEnabled: user.operator.wake_phrase_enabled ?? false,
    wakePhrase: user.operator.wake_phrase ?? null,
    speakAnswers: user.operator.speak_answers ?? true,
  }
  const firstName = getOperatorDisplayName(user).split(' ')[0]
  const data = await loadDashboard(supabase, accessRole)
  const canEdit = canEditDashboard(accessRole)
  const allowed = new Set(sectionsForRole(accessRole).map((section) => section.href))
  const surfaces = surfaceCards(data.counts).filter((card) => allowed.has(card.href))

  return (
    <div>
      {!accessRole && (
        <p style={{ background: '#FDECEE', padding: '12px 16px', borderRadius: '4px', marginBottom: '24px' }}>
          Your account has no data-access role yet, so client records are hidden. Ask an operator to set one.
        </p>
      )}

      <OperationsHome
        canEdit={canEdit}
        activeClients={data.activeClients}
        newIntakes={data.newIntakes}
        drafts={data.drafts}
        awaitingSignature={data.awaitingSignature}
        counties={data.counties}
        draftLinks={data.draftLinks}
        unsigned={data.unsigned}
        missingFile={data.missingFile}
        staleIntakes={data.staleIntakes}
        activity={data.activity}
      />

      <section style={{ marginTop: '8px' }}>
        <SectionLabel>Also in the portal</SectionLabel>
        <AskBar greeting={`Welcome back, ${firstName}.`} voiceSettings={voiceSettings} />
        {(accessRole === 'executive' || accessRole === 'operator' || accessRole === 'leadership_readonly') && (
          <StageSummary supabase={supabase} large={accessRole === 'leadership_readonly'} />
        )}
        {(accessRole === 'executive' || accessRole === 'operator' || accessRole === 'leadership_readonly') && (
          <NeedsAttention supabase={supabase} />
        )}
        {accessRole === 'case_manager' && <MyDay supabase={supabase} />}
        {(accessRole === 'executive' || accessRole === 'operator') && (
          <p style={{ fontSize: '14px', color: 'rgba(10,10,10,0.65)' }}>
            Google sync: {data.counts.googleConnected ? 'Connected' : 'Not connected'}
          </p>
        )}
        <div className="ops-surfaces" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
          {surfaces.map((card) => (
            <SurfaceCard key={card.href} {...card} />
          ))}
        </div>
      </section>
    </div>
  )
}

function surfaceCards(counts: Awaited<ReturnType<typeof loadDashboard>>['counts']): Surface[] {
  return [
    { href: '/admin/my-day', kicker: 'Office', title: 'My Day', description: 'Your tasks and reminders, plus a place to log a call, email, meeting, or note.' },
    { href: '/admin/contacts', kicker: 'Office', title: 'Contacts', description: 'Partner and agency staff, funders, donors, vendors, volunteers, and their organizations.' },
    { href: '/admin/participants', kicker: 'Case management', title: 'Participants', description: `Every family and individual. ${counts.participants} total · ${counts.activeParticipants} active.` },
    { href: '/admin/cohorts', kicker: 'Programs', title: 'Cohorts', description: `Specific instances of every program. ${counts.cohorts} total · ${counts.activeCohorts} running now.` },
    { href: '/admin/programs', kicker: 'Programs', title: 'Programs', description: `The programs offered. ${counts.programs} active.` },
    { href: '/admin/organizations', kicker: 'Relationships', title: 'Funders & Partners', description: `Institutional relationships. ${counts.funders} funders + ${Math.max(counts.organizations - counts.funders, 0)} partners.` },
    { href: '/admin/grants', kicker: 'Funding', title: 'Grants Pipeline', description: `Grant applications from draft through close. ${counts.grants} total · ${counts.activeGrants} active.` },
    { href: '/admin/media', kicker: 'Website', title: 'Photos & Videos', description: `Event photos and program videos for the public gallery. ${counts.media} items · ${counts.photos} photos · ${counts.videos} videos.` },
    { href: '/admin/intakes', kicker: 'Get Help', title: 'Get Help Requests', description: `Incoming requests from families. ${counts.intakes} total · ${counts.newIntakes} new.` },
    { href: '/admin/documents', kicker: 'Documents', title: 'Document Library', description: 'Policies, financials, programs, and board minutes. Each one can be searched once it has been processed.' },
    { href: '/admin/intelligence', kicker: 'Ask questions', title: 'Intelligence', description: 'Ask about documents and intake records. Answers include their sources.' },
    { href: '/admin/donors', kicker: 'Giving', title: 'Donor Management', description: 'Donor records, gift history, and CSV import.' },
    { href: '/admin/obr', kicker: 'OBR', title: 'Organizational Behavioral Readiness', description: 'Governance, staff, policy, and financial sections, evidence for the checklist, and the evaluator decision.' },
    { href: '/admin/coalition', kicker: 'Coalition', title: 'Coalition Partners', description: 'Agreements, partner check-ins, and shared program coordination.' },
  ]
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'rgba(10,10,10,0.5)', margin: '8px 0 16px', fontFamily: 'ui-monospace, Menlo, monospace' }}>
      {children}
    </div>
  )
}

function SurfaceCard({ href, kicker, title, description }: Surface) {
  return (
    <Link href={href} style={{ textDecoration: 'none', color: 'inherit' }}>
      <div style={cardStyle}>
        <div style={{ fontSize: '10px', fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#CE1126', marginBottom: '10px', fontFamily: 'ui-monospace, Menlo, monospace' }}>{kicker}</div>
        <h3 style={{ fontSize: '20px', lineHeight: 1.2, fontWeight: 600, margin: '0 0 12px', fontFamily: '"DM Serif Display", Georgia, serif' }}>{title}</h3>
        <p style={{ fontSize: '14px', lineHeight: 1.55, color: 'rgba(10,10,10,0.65)', margin: 0, flex: 1 }}>{description}</p>
        <div style={{ marginTop: '16px', fontSize: '12px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0A2548' }}>Open →</div>
      </div>
    </Link>
  )
}

const cardStyle: CSSProperties = {
  background: '#FFFFFF',
  border: '1px solid rgba(10,10,10,0.08)',
  padding: '24px',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
}
