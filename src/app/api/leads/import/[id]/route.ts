import { deleteImportBatch } from '@/server/import/import.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    return ok(await deleteImportBatch(id))
  } catch (error) {
    return handleRouteError(error)
  }
}
