import { createHash, randomUUID } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { ENV_SERVER } from '@/constants/env.server'
import { splitName } from '@/lib/leads/normalize'

export function capiConfigured(): boolean {
  return Boolean(ENV_SERVER.META_PIXEL_ID && ENV_SERVER.META_CAPI_ACCESS_TOKEN)
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function hashEmail(email?: string | null): string | undefined {
  if (!email) return undefined
  return sha256(email.trim().toLowerCase())
}

function hashPhone(phone?: string | null): string | undefined {
  if (!phone) return undefined
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '')
  return digits ? sha256(digits) : undefined
}

function hashName(value?: string | null): string | undefined {
  if (!value) return undefined
  return sha256(value.trim().toLowerCase().replace(/[^a-z\u00C0-\u024F]/gi, ''))
}

export type CapiUserData = {
  email?: string | null
  phone?: string | null
  firstName?: string | null
  lastName?: string | null
  country?: string | null
  clientIp?: string | null
  userAgent?: string | null
  fbp?: string | null
  fbc?: string | null
}

async function logEvent(input: {
  leadId?: string | null
  intakeSubmissionId?: string | null
  bookingId?: string | null
  eventName: string
  eventId: string
  status: 'sent' | 'failed' | 'skipped'
  httpStatus?: number | null
  response?: unknown
}) {
  const service = createServiceClient()
  await service.from('capi_events' as never).insert({
    lead_id: input.leadId ?? null,
    intake_submission_id: input.intakeSubmissionId ?? null,
    booking_id: input.bookingId ?? null,
    event_name: input.eventName,
    event_id: input.eventId,
    status: input.status,
    http_status: input.httpStatus ?? null,
    response: input.response ?? null,
  } as never)
}

export async function sendCapiEvent(input: {
  eventName: string
  eventId?: string
  eventTime?: number
  eventSourceUrl?: string | null
  userData: CapiUserData
  customData?: Record<string, unknown>
  leadId?: string | null
  intakeSubmissionId?: string | null
  bookingId?: string | null
  skip?: boolean
}) {
  const eventId = input.eventId || randomUUID()
  if (input.skip || !capiConfigured()) {
    await logEvent({
      ...input,
      eventId,
      status: 'skipped',
    })
    return { status: 'skipped' as const, eventId }
  }

  const names = splitName(
    [input.userData.firstName, input.userData.lastName].filter(Boolean).join(' '),
  )
  const payload = {
    data: [
      {
        event_name: input.eventName,
        event_time: input.eventTime ?? Math.floor(Date.now() / 1000),
        event_id: eventId,
        event_source_url: input.eventSourceUrl ?? undefined,
        action_source: 'website',
        user_data: {
          em: hashEmail(input.userData.email) ? [hashEmail(input.userData.email)] : undefined,
          ph: hashPhone(input.userData.phone) ? [hashPhone(input.userData.phone)] : undefined,
          fn: hashName(input.userData.firstName ?? names.first)
            ? [hashName(input.userData.firstName ?? names.first)]
            : undefined,
          ln: hashName(input.userData.lastName ?? names.last)
            ? [hashName(input.userData.lastName ?? names.last)]
            : undefined,
          country: input.userData.country
            ? [sha256(input.userData.country.trim().toLowerCase().slice(0, 2))]
            : undefined,
          client_ip_address: input.userData.clientIp ?? undefined,
          client_user_agent: input.userData.userAgent ?? undefined,
          fbp: input.userData.fbp ?? undefined,
          fbc: input.userData.fbc ?? undefined,
        },
        custom_data: input.customData,
      },
    ],
    test_event_code: ENV_SERVER.META_CAPI_TEST_EVENT_CODE || undefined,
  }

  const url = `https://graph.facebook.com/${ENV_SERVER.META_GRAPH_API_VERSION}/${ENV_SERVER.META_PIXEL_ID}/events?access_token=${ENV_SERVER.META_CAPI_ACCESS_TOKEN}`

  let lastStatus: number | null = null
  let lastBody: unknown = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 5000)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      clearTimeout(timer)
      lastStatus = res.status
      lastBody = await res.json().catch(() => null)
      if (res.ok) {
        await logEvent({
          ...input,
          eventId,
          status: 'sent',
          httpStatus: res.status,
          response: lastBody,
        })
        return { status: 'sent' as const, eventId }
      }
    } catch (err) {
      lastBody = { error: err instanceof Error ? err.message : 'request failed' }
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
  }

  await logEvent({
    ...input,
    eventId,
    status: 'failed',
    httpStatus: lastStatus,
    response: lastBody,
  })
  return { status: 'failed' as const, eventId }
}

export async function hashIntakeIpAfterCapi(submissionId: string | null | undefined) {
  if (!submissionId) return
  const service = createServiceClient()
  const { data } = await service
    .from('intake_submissions' as never)
    .select('payload')
    .eq('id', submissionId)
    .maybeSingle()
  const payload = ((data as { payload?: Record<string, unknown> } | null)?.payload ?? {}) as Record<
    string,
    unknown
  >
  if (!payload.client_ip) return
  const next = { ...payload }
  delete next.client_ip
  await service
    .from('intake_submissions' as never)
    .update({ payload: next } as never)
    .eq('id', submissionId)
}

export async function listRecentCapiEvents() {
  const service = createServiceClient()
  const { data } = await service
    .from('capi_events' as never)
    .select('id, event_name, event_id, status, http_status, created_at')
    .order('created_at', { ascending: false })
    .limit(20)
  return data ?? []
}
