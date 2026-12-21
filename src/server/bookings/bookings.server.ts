import { createHmac, timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { ENV_SERVER } from '@/constants/env.server'
import { normalizeEmail } from '@/lib/leads/normalize'
import {
  notifyBookingCancelled,
  notifyBookingCreated,
} from '@/server/notifications/notifications.server'
import { requireSession } from '@/server/shared/require-session'
import { getLead } from '@/server/leads/leads.server'
import { createClient } from '@/lib/supabase/server'
import { rescoreLead } from '@/server/scoring/scoring.server'

export function verifyCalcomSignature(rawBody: string, header: string | null) {
  const secret = ENV_SERVER.CALCOM_WEBHOOK_SECRET
  if (!secret || !header) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const received = header.replace(/^sha256=/, '')
  const a = Buffer.from(expected)
  const b = Buffer.from(received)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

type CalBookingFields = {
  uid?: string
  bookingId?: number
  title?: string
  startTime?: string
  endTime?: string
  attendees?: { name?: string; email?: string; timeZone?: string }[]
  location?: string
  videoCallData?: { url?: string }
  responses?: Record<string, { value?: unknown }>
  status?: string
}

type CalPayload = CalBookingFields & {
  triggerEvent?: string
  payload?: CalBookingFields
}

export async function handleCalcomEvent(body: CalPayload): Promise<{
  leadId: string | null
  uid: string | null
  email: string | null
  name: string | null
  created: boolean
}> {
  const empty = { leadId: null, uid: null, email: null, name: null, created: false }
  const trigger = body.triggerEvent ?? ''
  const payload = body.payload ?? body
  const uid = payload.uid
  const startTime = payload.startTime
  const attendee = payload.attendees?.[0]
  const email = normalizeEmail(attendee?.email)
  if (!uid || !startTime || !email) return empty

  const service = createServiceClient()
  const statusMap: Record<string, string> = {
    BOOKING_CREATED: 'booked',
    BOOKING_RESCHEDULED: 'rescheduled',
    BOOKING_CANCELLED: 'cancelled',
    MEETING_ENDED: 'completed',
  }
  const status = statusMap[trigger]
  if (!status) return empty

  let leadId: string | null = null
  const { data: lead } = await service
    .from('leads')
    .select('id, assigned_to')
    .eq('email_normalized', email)
    .maybeSingle()
  leadId = lead?.id ?? null

  if (!leadId) {
    const { data: contact } = await service
      .from('lead_contacts' as never)
      .select('lead_id')
      .eq('email_normalized', email)
      .maybeSingle()
    leadId = (contact as { lead_id?: string } | null)?.lead_id ?? null
  }

  if (!leadId && (trigger === 'BOOKING_CREATED' || trigger === 'BOOKING_RESCHEDULED')) {
    const companyValue = payload.responses?.company?.value
    const { data: created } = await service
      .from('leads')
      .insert({
        contact_name: attendee?.name ?? email,
        email,
        email_normalized: email,
        company: typeof companyValue === 'string' ? companyValue : null,
        source: 'cal_booking',
        created_via: 'cal_booking',
        outreach_status: 'booked',
        outreach_score: 80,
        stage: 'contacted',
        status: 'active',
        created_by: null,
      } as never)
      .select('id')
      .single()
    leadId = created?.id ?? null
  } else if (leadId && (trigger === 'BOOKING_CREATED' || trigger === 'BOOKING_RESCHEDULED')) {
    await service
      .from('leads')
      .update({ outreach_status: 'booked', stage: 'contacted' } as never)
      .eq('id', leadId)
  }

  await service.from('bookings' as never).upsert(
    {
      calcom_uid: uid,
      calcom_booking_id: payload.bookingId ?? null,
      lead_id: leadId,
      title: payload.title ?? null,
      start_at: startTime,
      end_at: payload.endTime ?? null,
      timezone: attendee?.timeZone ?? null,
      attendee_name: attendee?.name ?? null,
      attendee_email: email,
      location: typeof payload.location === 'string' ? payload.location : null,
      meeting_url: payload.videoCallData?.url ?? null,
      status,
      raw: body,
      updated_at: new Date().toISOString(),
    } as never,
    { onConflict: 'calcom_uid' },
  )

  if (leadId) await rescoreLead(leadId)
  if (leadId && (trigger === 'BOOKING_CREATED' || trigger === 'BOOKING_RESCHEDULED')) {
    const { pauseEnrollmentsForLead } = await import('@/server/outreach/enroll')
    await pauseEnrollmentsForLead(leadId, 'booked')
  }
  if (leadId && trigger === 'BOOKING_CREATED') {
    await notifyBookingCreated(leadId, payload.title ?? email)
  }
  if (leadId && trigger === 'BOOKING_CANCELLED') {
    await notifyBookingCancelled(leadId, payload.title ?? email)
  }

  return {
    leadId,
    uid,
    email,
    name: attendee?.name ?? null,
    created: trigger === 'BOOKING_CREATED',
  }
}

export async function getLeadBookings(leadId: string) {
  await getLead(leadId)
  const client = await createClient()
  const { data } = await client
    .from('bookings' as never)
    .select('*')
    .eq('lead_id', leadId)
    .order('start_at', { ascending: false })
  return data ?? []
}

export async function getUpcomingBookings() {
  const { role } = await requireSession()
  if (role === 'member') return []
  const service = createServiceClient()
  const { data } = await service
    .from('bookings' as never)
    .select('*')
    .gte('start_at', new Date().toISOString())
    .order('start_at', { ascending: true })
    .limit(50)
  return data ?? []
}
