import { z } from 'zod'
import { importVerificationResults } from '@/server/verification/verification.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const schema = z.object({
  verifier: z.string().min(1),
  rows: z.array(z.object({ email: z.string(), result: z.string() })).max(10000),
})

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Invalid verification payload')
    return ok(await importVerificationResults(parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}
