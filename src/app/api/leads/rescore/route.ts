import { requireRole } from '@/server/shared/require-session'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok } from '@/lib/api/responses'
import { createServiceClient } from '@/lib/supabase/service'
import { rescoreLeads } from '@/server/scoring/scoring.server'

export async function POST() {
  try {
    await requireRole(['admin'])
    const service = createServiceClient()
    const { data } = await service
      .from('leads')
      .select('id')
      .in('outreach_status', ['raw', 'enriched'])
      .limit(500)
    const ids = (data ?? []).map((row) => row.id)
    return ok({ updated: await rescoreLeads(ids) })
  } catch (error) {
    return handleRouteError(error)
  }
}
