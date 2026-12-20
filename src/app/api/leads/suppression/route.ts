import { z } from 'zod'
import {
  addSuppressionValues,
  listSuppression,
} from '@/server/suppression/suppression.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, created, badRequest } from '@/lib/api/responses'

const schema = z.object({
  values: z.array(z.string()).min(1),
  reason: z.string().min(1),
  channel: z.string().nullable().optional(),
})

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    return ok(
      await listSuppression({
        type: searchParams.get('type') ?? undefined,
        channel: searchParams.get('channel') ?? undefined,
        reason: searchParams.get('reason') ?? undefined,
      }),
    )
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Invalid suppression payload')
    return created(await addSuppressionValues(parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}
