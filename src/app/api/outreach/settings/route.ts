import { z } from 'zod'
import { getOutreachSettings, saveOutreachSettings } from '@/server/outreach/campaigns'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

export async function GET() {
  try {
    return ok(await getOutreachSettings())
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = z
      .object({
        daily_caps: z.record(z.string(), z.number()).optional(),
        warmup_enabled: z.boolean().optional(),
        warmup_start: z.string().nullable().optional(),
        require_verified_email: z.boolean().optional(),
      })
      .safeParse(body)
    if (!parsed.success) return badRequest('Invalid settings')
    return ok(await saveOutreachSettings(parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}
