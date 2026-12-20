import { z } from 'zod'
import { previewImport } from '@/server/import/import.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const schema = z.object({
  rows: z.array(z.record(z.string(), z.string())).max(5000),
  transform: z.enum(['group_by_page']).optional(),
})

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Invalid preview payload')
    return ok(await previewImport(parsed.data.rows, parsed.data.transform))
  } catch (error) {
    return handleRouteError(error)
  }
}
