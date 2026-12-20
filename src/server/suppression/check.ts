import { createServiceClient } from '@/lib/supabase/service'
import { normalizeDomain, normalizeEmail, normalizePhone } from '@/lib/leads/normalize'
import { ENV_SERVER } from '@/constants/env.server'
import type { CountryCode } from 'libphonenumber-js'

export type SuppressionHit = {
  suppressed: boolean
  reasons: string[]
}

type SuppressionRow = {
  type: string
  value: string
  channel: string | null
  reason: string
}

export async function checkSuppression(input: {
  email?: string | null
  domain?: string | null
  phone?: string | null
  channel?: string | null
}): Promise<SuppressionHit> {
  const service = createServiceClient()
  const email = normalizeEmail(input.email)
  const domain =
    normalizeDomain(input.domain) ?? (email ? normalizeDomain(email, true) : null)
  const phone = normalizePhone(
    input.phone,
    ENV_SERVER.DEFAULT_PHONE_COUNTRY as CountryCode,
  )

  const values = [email, domain, phone].filter((v): v is string => Boolean(v))
  if (values.length === 0) return { suppressed: false, reasons: [] }

  const { data } = await service
    .from('suppression_list' as never)
    .select('type, value, channel, reason')
    .in('value', values)

  const rows = (data ?? []) as SuppressionRow[]
  const reasons: string[] = []
  for (const row of rows) {
    if (row.channel && input.channel && row.channel !== input.channel) continue
    if (row.channel && !input.channel) continue
    if (row.type === 'email' && email && row.value === email) reasons.push(row.reason)
    if (row.type === 'domain' && domain && row.value === domain) reasons.push(row.reason)
    if (row.type === 'phone' && phone && row.value === phone) reasons.push(row.reason)
  }
  return { suppressed: reasons.length > 0, reasons: [...new Set(reasons)] }
}

export async function addSuppression(input: {
  type: 'email' | 'domain' | 'phone'
  value: string
  channel?: string | null
  reason: string
  source?: string | null
  leadId?: string | null
  addedBy?: string | null
}): Promise<void> {
  const service = createServiceClient()
  let value = input.value.trim().toLowerCase()
  if (input.type === 'email') value = normalizeEmail(input.value) ?? value
  if (input.type === 'domain') value = normalizeDomain(input.value) ?? value
  if (input.type === 'phone') {
    value =
      normalizePhone(input.value, ENV_SERVER.DEFAULT_PHONE_COUNTRY as CountryCode) ??
      value
  }
  let existingQuery = service
    .from('suppression_list' as never)
    .select('id')
    .eq('type', input.type)
    .eq('value', value)
  existingQuery = input.channel
    ? existingQuery.eq('channel', input.channel)
    : existingQuery.is('channel', null)
  const { data: existing } = await existingQuery.maybeSingle()
  if (existing) return

  await service.from('suppression_list' as never).insert({
    type: input.type,
    value,
    channel: input.channel ?? null,
    reason: input.reason,
    source: input.source ?? null,
    lead_id: input.leadId ?? null,
    added_by: input.addedBy ?? null,
  } as never)
}
