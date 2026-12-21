import { z } from 'zod'
import { enrollLeads, previewEnroll } from '@/server/outreach/enroll'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const schema = z.object({
  campaignId: z.string().uuid(),
  leadIds: z.array(z.string().uuid()).min(1),
  assignedTo: z.string().uuid().nullable().optional(),
  preview: z.boolean().optional(),
})

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Invalid enroll payload')
    if (parsed.data.preview) {
      return ok(await previewEnroll(parsed.data.campaignId, parsed.data.leadIds))
    }
    return ok(await enrollLeads(parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}
