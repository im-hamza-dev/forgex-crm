import { createServiceClient } from '@/lib/supabase/service'
import { scoreLead } from '@/lib/leads/scoring'
import { OUTREACH_QUALIFY_THRESHOLD } from '@/constants/scoring'

export async function rescoreLead(leadId: string): Promise<void> {
  const service = createServiceClient()
  const { data: lead } = await service.from('leads').select('*').eq('id', leadId).maybeSingle()
  if (!lead) return

  const result = scoreLead(lead)
  const current = (lead as { outreach_status?: string }).outreach_status
  let nextStatus = current
  if (current === 'raw') nextStatus = 'enriched'
  if (
    (current === 'raw' || current === 'enriched' || nextStatus === 'enriched') &&
    result.score >= OUTREACH_QUALIFY_THRESHOLD
  ) {
    nextStatus = 'qualified'
  }

  await service
    .from('leads')
    .update({
      outreach_score: result.score,
      score_breakdown: result.breakdown,
      score_updated_at: new Date().toISOString(),
      enrichment_stage: 'done',
      outreach_status: nextStatus,
    } as never)
    .eq('id', leadId)
}

export async function rescoreLeads(leadIds: string[]): Promise<number> {
  for (const id of leadIds) {
    await rescoreLead(id)
  }
  return leadIds.length
}
