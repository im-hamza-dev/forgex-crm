import { getLeadBookings } from '@/server/bookings/bookings.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    return ok(await getLeadBookings(id))
  } catch (error) {
    return handleRouteError(error)
  }
}
