import { after } from 'next/server'
import { handleCalcomEvent, verifyCalcomSignature } from '@/server/bookings/bookings.server'
import { sendCapiEvent } from '@/server/meta/capi'
import { splitName } from '@/lib/leads/normalize'

export async function POST(request: Request) {
  const raw = await request.text()
  const signature = request.headers.get('x-cal-signature-256')
  if (!verifyCalcomSignature(raw, signature)) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 })
  }

  try {
    const body = JSON.parse(raw) as Parameters<typeof handleCalcomEvent>[0]
    const result = await handleCalcomEvent(body)
    if (result.created && result.uid) {
      after(async () => {
        const names = splitName(result.name)
        await sendCapiEvent({
          eventName: 'Schedule',
          eventId: `booking_${result.uid}`,
          leadId: result.leadId,
          userData: {
            email: result.email,
            firstName: names.first,
            lastName: names.last,
          },
        })
      })
    }
  } catch (err) {
    console.error('[calcom webhook]', err)
  }

  return Response.json({ ok: true })
}
