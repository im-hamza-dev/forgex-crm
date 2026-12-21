import { z } from 'zod'
import { approveLines, saveDraftLines } from '@/server/first-lines/first-lines.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const saveSchema = z.object({
  action: z.literal('save'),
  lines: z.record(z.string(), z.string()),
})
const approveSchema = z.object({
  action: z.literal('approve'),
  leadIds: z.array(z.string().uuid()).min(1),
})

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const save = saveSchema.safeParse(body)
    if (save.success) return ok(await saveDraftLines(save.data.lines))
    const approve = approveSchema.safeParse(body)
    if (approve.success) return ok(await approveLines(approve.data.leadIds))
    return badRequest('Invalid first-line payload')
  } catch (error) {
    return handleRouteError(error)
  }
}
