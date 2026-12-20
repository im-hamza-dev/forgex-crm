import { requireRole } from '@/server/shared/require-session'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok } from '@/lib/api/responses'
import { sendCapiEvent } from '@/server/meta/capi'

export async function POST() {
  try {
    await requireRole(['admin'])
    const result = await sendCapiEvent({
      eventName: 'Lead',
      userData: { email: 'capi-test@example.com' },
    })
    return ok(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
