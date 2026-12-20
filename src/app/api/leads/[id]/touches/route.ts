import { z } from 'zod'
import { listLeadTouches, logTouch } from '@/server/outreach/touches'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, created, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    return ok(await listLeadTouches(id))
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    const body: unknown = await request.json()
    const parsed = z
      .object({
        channel: z.string(),
        direction: z.string().optional(),
        subject: z.string().nullable().optional(),
        body: z.string().nullable().optional(),
        outcome: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
        externalUrl: z.string().nullable().optional(),
      })
      .safeParse(body)
    if (!parsed.success) return badRequest('Invalid touch')
    return created(await logTouch({ leadId: id, ...parsed.data }))
  } catch (error) {
    return handleRouteError(error)
  }
}
