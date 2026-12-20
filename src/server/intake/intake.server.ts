import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { ENV_SERVER } from '@/constants/env.server'
import {
  normalizeDomain,
  normalizeEmail,
  normalizePhone,
} from '@/lib/leads/normalize'
import {
  notifyInboundLead,
} from '@/server/notifications/notifications.server'
import { checkSuppression } from '@/server/suppression/check'
import { rescoreLead } from '@/server/scoring/scoring.server'
import type { CountryCode } from 'libphonenumber-js'

export type IntakePayload = {
  name: string
  email: string
  company?: string
  phone?: string
  message?: string
  service_interest?: string
  budget_range?: string
  timeline?: string
  consent?: boolean
  form_id?: string
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_term?: string
  utm_content?: string
  referrer?: string
  landing_page?: string
  website_url_hp?: string
  turnstile_token?: string
}

function hashIp(ip: string): string {
  return createHash('sha256')
    .update(`${ip}${ENV_SERVER.RATE_LIMIT_SALT}`)
    .digest('hex')
}

async function hitRateLimit(
  key: string,
  windowMs: number,
  max: number,
): Promise<boolean> {
  const service = createServiceClient()
  const windowStart = new Date(
    Math.floor(Date.now() / windowMs) * windowMs,
  ).toISOString()
  const { data } = await service
    .from('rate_limits' as never)
    .select('count')
    .eq('key', key)
    .eq('window_start', windowStart)
    .maybeSingle()
  const current = (data as { count?: number } | null)?.count ?? 0
  if (current >= max) return true
  await service.from('rate_limits' as never).upsert({
    key,
    window_start: windowStart,
    count: current + 1,
  } as never)
  return false
}

async function verifyTurnstile(token: string | undefined): Promise<boolean> {
  if (!ENV_SERVER.TURNSTILE_SECRET_KEY) return true
  if (!token) return false
  const body = new URLSearchParams({
    secret: ENV_SERVER.TURNSTILE_SECRET_KEY,
    response: token,
  })
  const res = await fetch(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    { method: 'POST', body },
  )
  const json = (await res.json()) as { success?: boolean }
  return Boolean(json.success)
}

export async function processIntake(input: {
  payload: IntakePayload
  ip: string
  userAgent: string | null
}): Promise<{ status: number; retryAfter?: number }> {
  const service = createServiceClient()
  const ipHash = hashIp(input.ip || 'unknown')

  if (await hitRateLimit(`ip:${ipHash}`, 10 * 60 * 1000, 5)) {
    return { status: 429, retryAfter: 600 }
  }

  const email = normalizeEmail(input.payload.email)
  if (!email) return { status: 400 }

  if (await hitRateLimit(`email:${email}`, 24 * 60 * 60 * 1000, 3)) {
    return { status: 429, retryAfter: 3600 }
  }

  if (!(await verifyTurnstile(input.payload.turnstile_token))) {
    return { status: 400 }
  }

  const { data: submission } = await service
    .from('intake_submissions' as never)
    .insert({
      form_id: input.payload.form_id ?? 'contact_page',
      payload: input.payload,
      ip_hash: ipHash,
      user_agent: input.userAgent,
      status: 'received',
    } as never)
    .select('id')
    .single()

  const submissionId = (submission as { id: string } | null)?.id

  if (input.payload.website_url_hp?.trim()) {
    if (submissionId) {
      await service
        .from('intake_submissions' as never)
        .update({ status: 'spam' } as never)
        .eq('id', submissionId)
    }
    return { status: 200 }
  }

  const phone = normalizePhone(
    input.payload.phone,
    ENV_SERVER.DEFAULT_PHONE_COUNTRY as CountryCode,
  )
  const domain =
    normalizeDomain(input.payload.company) ?? normalizeDomain(email, true)

  const { data: existingByEmail } = await service
    .from('leads')
    .select('id, assigned_to, outreach_status, do_not_contact')
    .eq('email_normalized', email)
    .maybeSingle()

  let existing = existingByEmail
  let leadId = existing?.id ?? null
  let matched = Boolean(existing)

  if (!leadId) {
    const { data: contact } = await service
      .from('lead_contacts' as never)
      .select('lead_id')
      .eq('email_normalized', email)
      .maybeSingle()
    leadId = (contact as { lead_id?: string } | null)?.lead_id ?? null
    matched = Boolean(leadId)
    if (leadId) {
      const { data: contactLead } = await service
        .from('leads')
        .select('id, assigned_to, outreach_status, do_not_contact')
        .eq('id', leadId)
        .maybeSingle()
      existing = contactLead
    }
  }

  if (leadId && existing) {
    let authorId = existing.assigned_to
    if (!authorId) {
      const { data: admin } = await service
        .from('profiles')
        .select('id')
        .eq('role', 'admin')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle()
      authorId = admin?.id ?? null
    }
    if (authorId) {
      await service.from('lead_notes').insert({
        lead_id: leadId,
        author_id: authorId,
        content: `Submitted website form: ${input.payload.message ?? ''}`,
        note_type: 'note',
      })
    }
    const nextStatus =
      existing.do_not_contact || existing.outreach_status === 'booked'
        ? existing.outreach_status
        : 'replied'
    await service
      .from('leads')
      .update({
        last_inbound_at: new Date().toISOString(),
        outreach_status: nextStatus,
      } as never)
      .eq('id', leadId)
    await notifyInboundLead(leadId, input.payload.name)
  } else if (!leadId) {
    const { data: created } = await service
      .from('leads')
      .insert({
        contact_name: input.payload.name,
        company: input.payload.company ?? null,
        email,
        email_normalized: email,
        phone: input.payload.phone ?? null,
        phone_e164: phone,
        domain,
        source: 'website',
        stage: 'new_lead',
        status: 'active',
        created_via: 'intake_form',
        outreach_status: 'qualified',
        outreach_score: 60,
        created_by: null,
        assigned_to: null,
        consent_marketing: input.payload.consent ?? null,
        consent_at: input.payload.consent ? new Date().toISOString() : null,
        consent_source: input.payload.form_id ?? 'contact_page',
        utm_source: input.payload.utm_source ?? null,
        utm_medium: input.payload.utm_medium ?? null,
        utm_campaign: input.payload.utm_campaign ?? null,
        utm_term: input.payload.utm_term ?? null,
        utm_content: input.payload.utm_content ?? null,
        referrer: input.payload.referrer ?? null,
        landing_page: input.payload.landing_page ?? null,
        description: input.payload.message ?? null,
        service_interest: null,
      } as never)
      .select('id')
      .single()
    leadId = created?.id ?? null
    if (leadId) {
      const suppression = await checkSuppression({ email, domain, phone })
      if (suppression.suppressed) {
        await service
          .from('leads')
          .update({ do_not_contact: true } as never)
          .eq('id', leadId)
      }
      await rescoreLead(leadId)
      await notifyInboundLead(leadId, input.payload.name)
    }
  }

  if (submissionId) {
    await service
      .from('intake_submissions' as never)
      .update({
        status: matched ? 'lead_matched' : 'lead_created',
        lead_id: leadId,
      } as never)
      .eq('id', submissionId)
  }

  return { status: 200 }
}

export async function listRecentIntake() {
  const service = createServiceClient()
  const { data } = await service
    .from('intake_submissions' as never)
    .select('id, form_id, status, created_at, lead_id')
    .order('created_at', { ascending: false })
    .limit(20)
  return data ?? []
}
