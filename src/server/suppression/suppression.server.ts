import { createServiceClient } from '@/lib/supabase/service'
import { requireRole } from '@/server/shared/require-session'
import { ForbiddenError, ValidationError } from '@/server/shared/errors'
import { addSuppression } from '@/server/suppression/check'
import { normalizeDomain, normalizeEmail, normalizePhone } from '@/lib/leads/normalize'
import { ENV_SERVER } from '@/constants/env.server'
import type { CountryCode } from 'libphonenumber-js'

export async function listSuppression(filters: {
  type?: string
  channel?: string
  reason?: string
}) {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  let query = service
    .from('suppression_list' as never)
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500)
  if (filters.type) query = query.eq('type', filters.type)
  if (filters.reason) query = query.eq('reason', filters.reason)
  if (filters.channel === 'all') query = query.is('channel', null)
  else if (filters.channel) query = query.eq('channel', filters.channel)
  const { data } = await query
  return data ?? []
}

function detectType(value: string): 'email' | 'domain' | 'phone' | null {
  if (normalizeEmail(value)) return 'email'
  if (normalizePhone(value, ENV_SERVER.DEFAULT_PHONE_COUNTRY as CountryCode)) return 'phone'
  if (normalizeDomain(value)) return 'domain'
  return null
}

export async function addSuppressionValues(input: {
  values: string[]
  reason: string
  channel?: string | null
}) {
  const session = await requireRole(['admin', 'manager'])
  let added = 0
  for (const raw of input.values) {
    const value = raw.trim()
    if (!value) continue
    const type = detectType(value)
    if (!type) continue
    await addSuppression({
      type,
      value,
      reason: input.reason,
      channel: input.channel ?? null,
      source: 'manual',
      addedBy: session.user.id,
    })
    added += 1
  }
  if (added === 0) throw new ValidationError('No valid suppression values')
  return { added }
}

export async function removeSuppression(id: string) {
  const session = await requireRole(['admin'])
  if (session.role !== 'admin') throw new ForbiddenError()
  const service = createServiceClient()
  await service.from('suppression_list' as never).delete().eq('id', id)
}
