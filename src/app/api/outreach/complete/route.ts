import { z } from 'zod'
import { completeQueueItem } from '@/server/outreach/touches'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'

const schema = z.object({
  enrollmentId: z.string().uuid(),
  action: z.enum(['done', 'replied', 'skipped', 'bounced', 'unsubscribed', 'dnc', 'booked', 'snooze']),
  editedBody: z.string().optional(),
  editedSubject: z.string().optional(),
  notes: z.string().optional(),
  outcome: z.string().optional(),
  snoozeDays: z.number().optional(),
  overrideCap: z.boolean().optional(),
  overrideVerify: z.boolean().optional(),
})

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Invalid queue action')
    return ok(await completeQueueItem(parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}
