import { z } from 'zod'
import { listCampaigns, saveCampaign } from '@/server/outreach/campaigns'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, created, badRequest } from '@/lib/api/responses'

const schema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  steps: z
    .array(
      z.object({
        channel: z.string(),
        delay_days: z.number().int().min(0).max(60),
        subject_template: z.string().nullable().optional(),
        body_template: z.string().min(1),
      }),
    )
    .min(1),
})

export async function GET() {
  try {
    return ok(await listCampaigns())
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Invalid campaign')
    return created(await saveCampaign(parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}
