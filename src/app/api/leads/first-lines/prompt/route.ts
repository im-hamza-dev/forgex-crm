import { z } from 'zod'
import { buildPromptForLeads } from '@/server/first-lines/first-lines.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const schema = z.object({ leadIds: z.array(z.string().uuid()).min(1).max(25) })

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Select 1 to 25 leads')
    return ok(await buildPromptForLeads(parsed.data.leadIds))
  } catch (error) {
    return handleRouteError(error)
  }
}
