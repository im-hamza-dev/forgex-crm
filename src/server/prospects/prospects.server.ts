import { createServiceClient } from '@/lib/supabase/service'
import { requireRole } from '@/server/shared/require-session'
import { ForbiddenError } from '@/server/shared/errors'
import { addSuppression } from '@/server/suppression/check'
import { rescoreLeads } from '@/server/scoring/scoring.server'
import { getLeads } from '@/server/leads/leads.server'
import type { LeadFilters } from '@/types/leads'

export async function bulkProspectAction(input: {
  action: 'assign' | 'promote' | 'dead' | 'suppress' | 'delete' | 'rescore'
  leadIds: string[]
  assignedTo?: string | null
  filters?: LeadFilters
  allMatching?: boolean
}) {
  const session = await requireRole(['admin', 'manager'])
  let ids = input.leadIds
  if (input.allMatching) {
    const page = await getLeads({
      ...(input.filters ?? {}),
      view: 'prospects',
      page: 1,
      pageSize: 200,
    })
    ids = page.data.map((l) => l.id)
  }
  if (ids.length === 0) return { updated: 0 }

  const service = createServiceClient()

  if (input.action === 'assign') {
    await service.from('leads').update({ assigned_to: input.assignedTo ?? null }).in('id', ids)
  }
  if (input.action === 'promote') {
    await service
      .from('leads')
      .update({ outreach_status: 'qualified' } as never)
      .in('id', ids)
  }
  if (input.action === 'dead') {
    await service
      .from('leads')
      .update({ outreach_status: 'dead' } as never)
      .in('id', ids)
  }
  if (input.action === 'suppress') {
    const { data } = await service
      .from('leads')
      .select('id, email, domain, phone_e164')
      .in('id', ids)
    for (const lead of data ?? []) {
      if (lead.email) {
        await addSuppression({
          type: 'email',
          value: lead.email,
          reason: 'manual',
          source: 'prospects',
          leadId: lead.id,
          addedBy: session.user.id,
        })
      }
      await service
        .from('leads')
        .update({ do_not_contact: true, outreach_status: 'do_not_contact' } as never)
        .eq('id', lead.id)
    }
  }
  if (input.action === 'delete') {
    if (session.role !== 'admin') throw new ForbiddenError('Only admin can delete prospects')
    await service.from('leads').delete().in('id', ids)
  }
  if (input.action === 'rescore') {
    await rescoreLeads(ids)
  }
  return { updated: ids.length }
}

export async function exportLeadsCsv(input: {
  view: 'pipeline' | 'prospects'
  leadIds?: string[]
  columns?: string[]
}) {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  let query = service
    .from('leads')
    .select(
      'id, company, contact_name, job_title, email, phone, country, source, outreach_status, outreach_score, assigned_to, created_at, domain, linkedin_url',
    )
  if (input.view === 'prospects') {
    query = query.in('outreach_status', ['raw', 'enriched'])
  } else {
    query = query.not('outreach_status', 'in', '(raw,enriched)')
  }
  if (input.leadIds?.length) query = query.in('id', input.leadIds)
  const { data } = await query.limit(5000)
  const columns = input.columns?.length
    ? input.columns
    : ['company', 'contact_name', 'email', 'phone', 'country', 'source', 'outreach_status', 'outreach_score']
  const header = columns.join(',')
  const lines = (data ?? []).map((row) =>
    columns
      .map((col) => {
        const value = String((row as Record<string, unknown>)[col] ?? '')
        return `"${value.replace(/"/g, '""')}"`
      })
      .join(','),
  )
  return [header, ...lines].join('\n')
}
