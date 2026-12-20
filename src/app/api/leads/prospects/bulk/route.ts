import { z } from 'zod'
import { bulkProspectAction } from '@/server/prospects/prospects.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const schema = z.object({
  action: z.enum(['assign', 'promote', 'dead', 'suppress', 'delete', 'rescore']),
  leadIds: z.array(z.string().uuid()).default([]),
  assignedTo: z.string().uuid().nullable().optional(),
  allMatching: z.boolean().optional(),
  filters: z.record(z.string(), z.unknown()).optional(),
})

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Invalid bulk action')
    return ok(
      await bulkProspectAction({
        ...parsed.data,
        filters: parsed.data.filters as never,
      }),
    )
  } catch (error) {
    return handleRouteError(error)
  }
}
