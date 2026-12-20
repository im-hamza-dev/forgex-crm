import { handleCalcomEvent, verifyCalcomSignature } from '@/server/bookings/bookings.server'

export async function POST(request: Request) {
  const raw = await request.text()
  const signature = request.headers.get('x-cal-signature-256')
  if (!verifyCalcomSignature(raw, signature)) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 })
  }

  try {
    const body = JSON.parse(raw) as Parameters<typeof handleCalcomEvent>[0]
    await handleCalcomEvent(body)
  } catch (err) {
    console.error('[calcom webhook]', err)
  }

  return Response.json({ ok: true })
}
