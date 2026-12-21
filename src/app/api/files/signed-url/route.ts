import { z } from 'zod'
import { getSignedFileUrl } from '@/server/storage/sign'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

const querySchema = z.object({
  resource: z.enum([
    'lead_attachment',
    'project_file',
    'client_document',
    'outreach_screenshot',
  ]),
  id: z.string().uuid(),
  download: z.enum(['0', '1']).optional(),
})

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const parsed = querySchema.safeParse({
      resource: url.searchParams.get('resource'),
      id: url.searchParams.get('id'),
      download: url.searchParams.get('download') ?? undefined,
    })
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Invalid query')
    }
    if (!isUuid(parsed.data.id)) return badRequest('Invalid id')
    const data = await getSignedFileUrl({
      resource: parsed.data.resource,
      id: parsed.data.id,
      download: parsed.data.download === '1',
    })
    return ok(data)
  } catch (error) {
    return handleRouteError(error)
  }
}
