import { DashboardShell } from '@/components/layout'
import {
  LeadPipelineChart,
  LeadSourcesChart,
  RevenueCard,
  ActiveProjectsTable,
  TeamActivityTable,
  DateRangeDropdown,
} from '@/components/reports'
import { getReportsData } from '@/server/reports/reports.server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ROUTES } from '@/constants/routes'

export const metadata = { title: 'Reports' }

interface ReportsPageProps {
  searchParams: Promise<{ range?: string }>
}

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(ROUTES.LOGIN)

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') redirect(ROUTES.DASHBOARD)

  const { range = 'Last 30 days' } = await searchParams
  const data = await getReportsData(range)

  return (
    <DashboardShell title="Reports">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-[22px] font-bold" style={{ color: 'var(--color-text-heading)' }}>
          Reports
        </h2>
        <DateRangeDropdown value={range} />
      </div>

      <div className="mb-4">
        <LeadPipelineChart stages={data.pipelineStages} kpis={data.pipelineKpis} />
      </div>

      <div className="flex gap-4 mb-4">
        <LeadSourcesChart sources={data.leadSources} />
        <RevenueCard data={data.revenue} />
      </div>

      <div className="mb-4">
        <ActiveProjectsTable projects={data.activeProjects} />
      </div>

      <TeamActivityTable stats={data.teamStats} />

      <div className="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h3 className="text-[16px] font-bold mb-2">Outreach reply rate by channel</h3>
        <p className="text-[12px] text-[var(--color-text-muted)] mb-3">
          Replies divided by outbound done touches in the selected range.
        </p>
        {data.touchesByChannel.map((row) => (
          <p key={row.channel} className="text-[13px]">
            {row.channel}: {row.replies}/{row.outbound}
            {row.outbound ? ` (${Math.round((row.replies / row.outbound) * 100)}%)` : ''}
          </p>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h3 className="text-[16px] font-bold mb-2">Campaigns</h3>
        {data.campaigns.map((row) => (
          <p key={row.campaign} className="text-[13px]">
            {row.campaign}: {row.enrolled} enrolled, {row.replied} replied, {row.booked} booked
          </p>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h3 className="text-[16px] font-bold mb-2">Import yield</h3>
        {data.imports.map((row) => (
          <p key={row.batch} className="text-[13px]">
            {row.batch}: raw {row.raw_count} → qualified {row.qualified} → replied {row.replied} →
            booked {row.booked}
          </p>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h3 className="text-[16px] font-bold mb-2">Bookings per week</h3>
        {data.bookingsByWeek.map((row) => (
          <p key={row.week} className="text-[13px]">
            {row.week}: {row.booked} booked, {row.completed} completed
          </p>
        ))}
      </div>
    </DashboardShell>
  )
}
