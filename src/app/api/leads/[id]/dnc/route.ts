import { z } from 'zod'
import { setLeadDnc } from '@/server/leads/leads.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

const schema = z.object({
  enabled: z.boolean(),
  reason: z.string().nullable().optional(),
})

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Invalid input')
    }
    return ok(await setLeadDnc(id, parsed.data.enabled, parsed.data.reason))
  } catch (error) {
    return handleRouteError(error)
  }
}
