import { createServiceClient } from '@/lib/supabase/service'
import { requireSession } from '@/server/shared/require-session'
import { ForbiddenError, ValidationError } from '@/server/shared/errors'
import { buildFirstLinePrompt, type FirstLineLead } from '@/constants/first-line-prompt'
import { splitName } from '@/lib/leads/normalize'

export async function buildPromptForLeads(leadIds: string[]) {
  const session = await requireSession()
  if (leadIds.length === 0 || leadIds.length > 25) {
    throw new ValidationError('Select between 1 and 25 leads')
  }
  const service = createServiceClient()
  const { data } = await service
    .from('leads')
    .select(
      'id, contact_name, company, assigned_to, created_by, segment, sub_niche, source_signal, ad_copy_sample, landing_page_type, google_rating, google_reviews_count, funding_stage, funding_date, accelerator',
    )
    .in('id', leadIds)

  const rows = (data ?? []) as Record<string, unknown>[]
  if (session.role === 'member') {
    const allowed = rows.every(
      (row) => row.assigned_to === session.user.id || row.created_by === session.user.id,
    )
    if (!allowed) throw new ForbiddenError()
  }

  const leads: FirstLineLead[] = rows.map((row) => ({
    id: String(row.id),
    first_name: splitName(String(row.contact_name ?? '')).first,
    company: (row.company as string | null) ?? null,
    segment: (row.segment as string | null) ?? null,
    sub_niche: (row.sub_niche as string | null) ?? null,
    source_signal: (row.source_signal as string | null) ?? null,
    ad_copy_sample: (row.ad_copy_sample as string | null) ?? null,
    landing_page_type: (row.landing_page_type as string | null) ?? null,
    google_rating: (row.google_rating as number | null) ?? null,
    google_reviews_count: (row.google_reviews_count as number | null) ?? null,
    funding_stage: (row.funding_stage as string | null) ?? null,
    funding_date: (row.funding_date as string | null) ?? null,
    accelerator: (row.accelerator as string | null) ?? null,
  }))

  return { prompt: buildFirstLinePrompt(leads), leads }
}

function cleanLine(value: string): string {
  return value.replace(/["“”]/g, '').replace(/[—–-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220)
}

export async function saveDraftLines(lines: Record<string, string>) {
  const session = await requireSession()
  const service = createServiceClient()
  const ids = Object.keys(lines)
  const { data } = await service.from('leads').select('id, assigned_to, created_by').in('id', ids)
  for (const row of data ?? []) {
    if (
      session.role === 'member' &&
      row.assigned_to !== session.user.id &&
      row.created_by !== session.user.id
    ) {
      throw new ForbiddenError()
    }
    const line = cleanLine(lines[row.id] ?? '')
    if (!line) continue
    await service
      .from('leads')
      .update({
        custom_line: line,
        custom_line_status: 'draft',
        custom_line_updated_by: session.user.id,
        custom_line_updated_at: new Date().toISOString(),
      } as never)
      .eq('id', row.id)
  }
  return { saved: ids.length }
}

export async function approveLines(leadIds: string[]) {
  const session = await requireSession()
  const service = createServiceClient()
  const { data } = await service
    .from('leads')
    .select('id, assigned_to, created_by, custom_line')
    .in('id', leadIds)
  for (const row of (data ?? []) as {
    id: string
    assigned_to: string | null
    created_by: string | null
    custom_line: string | null
  }[]) {
    if (
      session.role === 'member' &&
      row.assigned_to !== session.user.id &&
      row.created_by !== session.user.id
    ) {
      throw new ForbiddenError()
    }
    if (!row.custom_line) continue
    await service
      .from('leads')
      .update({
        custom_line_status: 'approved',
        custom_line_updated_by: session.user.id,
        custom_line_updated_at: new Date().toISOString(),
      } as never)
      .eq('id', row.id)
  }
  return { approved: leadIds.length }
}
