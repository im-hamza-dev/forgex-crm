import { getTodayQueue } from '@/server/outreach/queue'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok } from '@/lib/api/responses'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    return ok(
      await getTodayQueue({
        userId: searchParams.get('userId') ?? undefined,
        channel: searchParams.get('channel') ?? undefined,
        campaignId: searchParams.get('campaignId') ?? undefined,
      }),
    )
  } catch (error) {
    return handleRouteError(error)
  }
}
