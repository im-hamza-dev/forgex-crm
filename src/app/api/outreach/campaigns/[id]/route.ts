import { z } from 'zod'
import { getCampaign, setCampaignStatus } from '@/server/outreach/campaigns'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    return ok(await getCampaign(id))
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    const body: unknown = await request.json()
    const parsed = z.object({ status: z.string() }).safeParse(body)
    if (!parsed.success) return badRequest('Invalid status')
    return ok(await setCampaignStatus(id, parsed.data.status))
  } catch (error) {
    return handleRouteError(error)
  }
}
