import { z } from 'zod'
import { importChunk, listImportBatches } from '@/server/import/import.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const schema = z.object({
  batchId: z.string().uuid().optional(),
  rows: z.array(z.record(z.string(), z.string())).max(500),
  mapping: z.record(z.string(), z.string()),
  totalRows: z.number().int().min(1).max(5000),
  finalize: z.boolean().optional(),
  options: z.object({
    name: z.string().min(1),
    filename: z.string().optional(),
    defaultSource: z.string().min(1),
    assigneeMode: z.enum(['none', 'specific', 'round_robin']),
    assigneeId: z.string().uuid().nullable().optional(),
    roundRobinIds: z.array(z.string().uuid()).optional(),
    domainMatch: z.enum(['skip', 'add_contact']),
    defaultSegment: z.string().optional(),
    defaultSubNiche: z.string().optional(),
    transform: z.enum(['group_by_page']).optional(),
  }),
})

export async function GET() {
  try {
    return ok(await listImportBatches())
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Invalid import payload')
    }
    return ok(await importChunk(parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}
