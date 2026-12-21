import { createServiceClient } from '@/lib/supabase/service'
import { requireRole } from '@/server/shared/require-session'
import { ForbiddenError, NotFoundError, ValidationError } from '@/server/shared/errors'
import { ENV_SERVER } from '@/constants/env.server'
import {
  normalizeDomain,
  normalizeEmail,
  normalizeInstagram,
  normalizeLinkedIn,
  normalizePhone,
  splitName,
} from '@/lib/leads/normalize'
import { scoreLead } from '@/lib/leads/scoring'
import { checkSuppression } from '@/server/suppression/check'
import { rescoreLead } from '@/server/scoring/scoring.server'
import { notifyImportCompleted } from '@/server/notifications/notifications.server'
import type { CountryCode } from 'libphonenumber-js'
import type { ImportField } from '@/constants/import-fields'
import { classifyLandingPage } from '@/lib/leads/landing'
import { buildSourceSignal } from '@/lib/leads/signal'

export type MappedImportRow = Partial<Record<ImportField, string>>

export type ImportOptions = {
  name: string
  filename?: string
  defaultSource: string
  assigneeMode: 'none' | 'specific' | 'round_robin'
  assigneeId?: string | null
  roundRobinIds?: string[]
  domainMatch: 'skip' | 'add_contact'
  defaultSegment?: string
  defaultSubNiche?: string
  transform?: 'group_by_page'
}

export type PreviewCounts = {
  new: number
  duplicate: number
  duplicateInFile: number
  domainMatch: number
  invalid: number
  suppressed: number
  existingClient: number
}

export type PreviewRow = {
  index: number
  status: keyof PreviewCounts | 'ready'
  reason?: string
  row: MappedImportRow
}

function country(): CountryCode {
  return ENV_SERVER.DEFAULT_PHONE_COUNTRY as CountryCode
}

function contactName(row: MappedImportRow): string {
  if (row.contact_name?.trim()) return row.contact_name.trim()
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim()
}

export function groupByPage(rows: MappedImportRow[]): MappedImportRow[] {
  const groups = new Map<string, MappedImportRow[]>()
  for (const row of rows) {
    const key =
      row.meta_page_id?.trim() ||
      `${row.company ?? ''}::${normalizeDomain(row.landing_page_url ?? row.website) ?? ''}`
    const list = groups.get(key) ?? []
    list.push(row)
    groups.set(key, list)
  }
  return [...groups.values()].map((group) => {
    const first = { ...group[0]! }
    first.meta_ads_count = String(group.length)
    first.meta_ads_active = 'true'
    const landingCounts = new Map<string, number>()
    for (const row of group) {
      const url = row.landing_page_url ?? row.website ?? ''
      if (url) landingCounts.set(url, (landingCounts.get(url) ?? 0) + 1)
    }
    const topLanding = [...landingCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    if (topLanding) first.landing_page_url = topLanding
    const copy = group.find((row) => row.ad_copy_sample)?.ad_copy_sample
    if (copy) first.ad_copy_sample = copy.slice(0, 500)
    if (!first.company && first.meta_page_id) first.company = first.meta_page_id
    return first
  })
}

function isValidRow(row: MappedImportRow): boolean {
  const email = normalizeEmail(row.email)
  const phone = normalizePhone(row.phone, country())
  const linkedin = normalizeLinkedIn(row.linkedin_url)
  const hasIdentity = Boolean(
    email || phone || linkedin || row.website || row.landing_page_url || row.meta_page_id,
  )
  const hasLabel = Boolean(row.company?.trim() || contactName(row))
  return hasIdentity && hasLabel
}

async function loadLookups() {
  const service = createServiceClient()
  const [{ data: leads }, { data: contacts }, { data: clients }] = await Promise.all([
    service
      .from('leads')
      .select('id, email_normalized, phone_e164, domain, stage, status'),
    service.from('lead_contacts' as never).select('lead_id, email_normalized, phone_e164'),
    service.from('client_accounts').select('email, company'),
  ])
  return {
    leads: (leads ?? []) as {
      id: string
      email_normalized: string | null
      phone_e164: string | null
      domain: string | null
      stage: string
      status: string
    }[],
    contacts: (contacts ?? []) as {
      lead_id: string
      email_normalized: string | null
      phone_e164: string | null
    }[],
    clients: (clients ?? []) as { email: string; company: string | null }[],
  }
}

export async function previewImport(
  rows: MappedImportRow[],
  transform?: 'group_by_page',
): Promise<{
  counts: PreviewCounts
  rows: PreviewRow[]
  groupedFrom?: number
  groupedTo?: number
}> {
  await requireRole(['admin', 'manager'])
  const sourceRows = transform === 'group_by_page' ? groupByPage(rows) : rows
  const lookups = await loadLookups()
  const seen = new Set<string>()
  const counts: PreviewCounts = {
    new: 0,
    duplicate: 0,
    duplicateInFile: 0,
    domainMatch: 0,
    invalid: 0,
    suppressed: 0,
    existingClient: 0,
  }
  const preview: PreviewRow[] = []

  for (let i = 0; i < sourceRows.length; i++) {
    const row = sourceRows[i]!
    if (!isValidRow(row)) {
      counts.invalid += 1
      preview.push({ index: i, status: 'invalid', reason: 'Missing email, phone, or LinkedIn, or missing company/name', row })
      continue
    }
    const email = normalizeEmail(row.email)
    const phone = normalizePhone(row.phone, country())
    const domain = normalizeDomain(row.website) ?? (email ? normalizeDomain(email, true) : null)
    const key = email ?? phone ?? normalizeLinkedIn(row.linkedin_url) ?? `row-${i}`
    if (seen.has(key)) {
      counts.duplicateInFile += 1
      preview.push({ index: i, status: 'duplicateInFile', reason: 'Duplicate within file', row })
      continue
    }
    seen.add(key)

    const suppression = await checkSuppression({ email, domain, phone })
    if (suppression.suppressed) {
      counts.suppressed += 1
      preview.push({ index: i, status: 'suppressed', reason: suppression.reasons.join(', '), row })
      continue
    }

    const clientHit = lookups.clients.some((c) => {
      const clientEmail = normalizeEmail(c.email)
      const clientDomain = clientEmail ? normalizeDomain(clientEmail, true) : normalizeDomain(c.company)
      return (email && clientEmail === email) || (domain && clientDomain === domain)
    })
    const wonHit = lookups.leads.some(
      (l) =>
        (l.stage === 'won' || l.status === 'won') &&
        ((email && l.email_normalized === email) || (domain && l.domain === domain)),
    )
    if (clientHit || wonHit) {
      counts.existingClient += 1
      preview.push({ index: i, status: 'existingClient', reason: 'Existing client', row })
      continue
    }

    const dupLead = lookups.leads.find(
      (l) => (email && l.email_normalized === email) || (phone && l.phone_e164 === phone),
    )
    const dupContact = lookups.contacts.find(
      (c) => (email && c.email_normalized === email) || (phone && c.phone_e164 === phone),
    )
    if (dupLead || dupContact) {
      counts.duplicate += 1
      preview.push({ index: i, status: 'duplicate', reason: 'Duplicate of existing lead', row })
      continue
    }

    if (domain && lookups.leads.some((l) => l.domain === domain)) {
      counts.domainMatch += 1
      preview.push({ index: i, status: 'domainMatch', reason: 'Domain match', row })
      continue
    }

    counts.new += 1
    preview.push({ index: i, status: 'new', row })
  }

  return {
    counts,
    rows: preview,
    groupedFrom: transform === 'group_by_page' ? rows.length : undefined,
    groupedTo: transform === 'group_by_page' ? sourceRows.length : undefined,
  }
}

function nextAssignee(
  options: ImportOptions,
  index: number,
): string | null {
  if (options.assigneeMode === 'specific') return options.assigneeId ?? null
  if (options.assigneeMode === 'round_robin' && options.roundRobinIds?.length) {
    return options.roundRobinIds[index % options.roundRobinIds.length] ?? null
  }
  return null
}

export async function importChunk(input: {
  batchId?: string
  options: ImportOptions
  rows: MappedImportRow[]
  mapping: Record<string, string>
  totalRows: number
  finalize?: boolean
}) {
  const session = await requireRole(['admin', 'manager'])
  if (input.rows.length > 500) throw new ValidationError('Chunk size max is 500')
  const service = createServiceClient()

  let batchId = input.batchId
  if (!batchId) {
    const { data, error } = await service
      .from('import_batches' as never)
      .insert({
        name: input.options.name,
        filename: input.options.filename ?? null,
        uploaded_by: session.user.id,
        total_rows: input.totalRows,
        default_source: input.options.defaultSource,
        default_assignee: input.options.assigneeId ?? null,
        field_mapping: input.mapping,
        status: 'processing',
      } as never)
      .select('id')
      .single()
    if (error || !data) throw new ValidationError(error?.message ?? 'Could not create batch')
    batchId = (data as { id: string }).id
  }

  const workingRows =
    input.options.transform === 'group_by_page' ? groupByPage(input.rows) : input.rows
  const preview = await previewImport(workingRows)
  const lookups = await loadLookups()
  let imported = 0
  let merged = 0
  let skippedDuplicate = 0
  let skippedInvalid = 0
  let skippedSuppressed = 0

  for (const item of preview.rows) {
    if (item.status === 'invalid') {
      skippedInvalid += 1
      continue
    }
    if (item.status === 'duplicate' || item.status === 'duplicateInFile') {
      skippedDuplicate += 1
      continue
    }
    if (item.status === 'suppressed' || item.status === 'existingClient') {
      skippedSuppressed += 1
      continue
    }

    const row = item.row
    const email = normalizeEmail(row.email)
    const phone = normalizePhone(row.phone, country())
    const domain = normalizeDomain(row.website) ?? (email ? normalizeDomain(email, true) : null)
    const name = contactName(row) || splitName(row.contact_name).first || null

    if (item.status === 'domainMatch') {
      const existing = lookups.leads.find((l) => l.domain === domain)
      if (!existing || input.options.domainMatch === 'skip') {
        skippedDuplicate += 1
        continue
      }
      await service.from('lead_contacts' as never).insert({
        lead_id: existing.id,
        name,
        job_title: row.job_title ?? null,
        email,
        email_normalized: email,
        phone_e164: phone,
        linkedin_url: normalizeLinkedIn(row.linkedin_url),
        is_primary: false,
      } as never)
      merged += 1
      continue
    }

    const assigned = nextAssignee(input.options, imported)
    const scored = scoreLead({
      industry: row.industry,
      company_size: row.company_size,
      country: row.country,
      job_title: row.job_title,
      email,
      phone,
      linkedin_url: row.linkedin_url,
      domain,
      company: row.company,
      source: row.source || input.options.defaultSource,
      outreach_status: 'raw',
    })

    const landing = classifyLandingPage(row.landing_page_url ?? row.website)
    const signal = buildSourceSignal({
      source_signal: row.source_signal,
      meta_ads_active: row.meta_ads_active === 'true' || row.meta_ads_active === '1',
      meta_ads_count: row.meta_ads_count ? Number(row.meta_ads_count) : null,
      landing_page_type: landing.type,
      has_booking_tool: landing.hasBookingTool,
      google_rating: row.google_rating ? Number(row.google_rating) : null,
      google_reviews_count: row.google_reviews_count ? Number(row.google_reviews_count) : null,
      funding_stage: row.funding_stage,
      funding_date: row.funding_date,
      accelerator: row.accelerator,
      accelerator_batch: row.accelerator_batch,
    })

    const { data: created } = await service
      .from('leads')
      .insert({
        contact_name: name,
        company: row.company ?? null,
        email,
        email_normalized: email,
        phone: row.phone ?? null,
        phone_e164: phone,
        domain,
        linkedin_url: normalizeLinkedIn(row.linkedin_url),
        instagram_handle: normalizeInstagram(row.instagram_handle),
        job_title: row.job_title ?? null,
        country: row.country ?? null,
        industry: row.industry ?? null,
        company_size: row.company_size ?? null,
        description: row.notes ?? null,
        tags: row.tags ? row.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        source: (row.source || input.options.defaultSource || 'csv_import') as never,
        stage: 'new_lead',
        status: 'active',
        created_via: 'import',
        outreach_status: 'raw',
        outreach_score: scored.score,
        score_breakdown: scored.breakdown,
        priority: scored.tier,
        created_by: session.user.id,
        assigned_to: assigned,
        import_batch_id: batchId,
        segment: row.segment || input.options.defaultSegment || 'other',
        sub_niche: row.sub_niche || input.options.defaultSubNiche || null,
        facebook_url: row.facebook_url ?? null,
        source_signal: signal,
        meta_ads_active: row.meta_ads_active === 'true' || row.meta_ads_active === '1',
        meta_ads_count: row.meta_ads_count ? Number(row.meta_ads_count) : null,
        meta_ads_last_seen: row.meta_ads_last_seen ?? null,
        meta_page_id: row.meta_page_id ?? null,
        meta_page_url: row.meta_page_url ?? null,
        ad_library_url: row.ad_library_url ?? null,
        ad_copy_sample: row.ad_copy_sample?.slice(0, 500) ?? null,
        landing_page_url: row.landing_page_url ?? row.website ?? null,
        landing_page_type: landing.type,
        has_booking_tool: landing.hasBookingTool,
        google_place_id: row.google_place_id ?? null,
        google_rating: row.google_rating ? Number(row.google_rating) : null,
        google_reviews_count: row.google_reviews_count ? Number(row.google_reviews_count) : null,
        city: row.city ?? null,
        address: row.address ?? null,
        funding_stage: row.funding_stage ?? null,
        funding_amount_usd: row.funding_amount_usd ? Number(row.funding_amount_usd) : null,
        funding_date: row.funding_date ?? null,
        accelerator: row.accelerator ?? null,
        accelerator_batch: row.accelerator_batch ?? null,
        investors: row.investors ?? null,
        signal_payload: row,
      } as never)
      .select('id')
      .single()

    if (created) {
      imported += 1
      await rescoreLead((created as { id: string }).id)
    }
  }

  const { data: batch } = await service
    .from('import_batches' as never)
    .select('*')
    .eq('id', batchId)
    .single()
  const current = (batch ?? {
    imported_count: 0,
    merged_count: 0,
    skipped_duplicate: 0,
    skipped_invalid: 0,
    skipped_suppressed: 0,
  }) as {
    imported_count: number
    merged_count: number
    skipped_duplicate: number
    skipped_invalid: number
    skipped_suppressed: number
  }

  await service
    .from('import_batches' as never)
    .update({
      imported_count: current.imported_count + imported,
      merged_count: current.merged_count + merged,
      skipped_duplicate: current.skipped_duplicate + skippedDuplicate,
      skipped_invalid: current.skipped_invalid + skippedInvalid,
      skipped_suppressed: current.skipped_suppressed + skippedSuppressed,
      status: input.finalize ? 'completed' : 'processing',
      completed_at: input.finalize ? new Date().toISOString() : null,
    } as never)
    .eq('id', batchId)

  if (input.finalize) {
    await notifyImportCompleted(session.user.id, input.options.name)
  }

  return {
    batchId,
    imported,
    merged,
    skippedDuplicate,
    skippedInvalid,
    skippedSuppressed,
  }
}

export async function listImportBatches() {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  const { data } = await service
    .from('import_batches' as never)
    .select('*')
    .order('created_at', { ascending: false })
  return data ?? []
}

export async function deleteImportBatch(batchId: string) {
  const session = await requireRole(['admin'])
  if (session.role !== 'admin') throw new ForbiddenError()
  const service = createServiceClient()
  const { data: batch } = await service
    .from('import_batches' as never)
    .select('id')
    .eq('id', batchId)
    .maybeSingle()
  if (!batch) throw new NotFoundError('Batch not found')

  const { data: leads } = await service
    .from('leads')
    .select('id, outreach_status, touch_count')
    .eq('import_batch_id', batchId)

  const deletable = ((leads ?? []) as { id: string; outreach_status: string; touch_count: number }[])
    .filter((l) => (l.outreach_status === 'raw' || l.outreach_status === 'enriched') && (l.touch_count ?? 0) === 0)

  if (deletable.length > 0) {
    await service.from('leads').delete().in('id', deletable.map((l) => l.id))
  }

  await service
    .from('import_batches' as never)
    .update({ status: 'deleted' } as never)
    .eq('id', batchId)

  return { deleted: deletable.length }
}
