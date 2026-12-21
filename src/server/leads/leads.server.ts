import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireSession, requireRole } from '@/server/shared/require-session'
import {
  ForbiddenError,
  NotFoundError,
  SupabaseError,
  ValidationError,
} from '@/server/shared/errors'
import type {
  Lead,
  LeadActivity,
  LeadActivityAction,
  LeadAttachment,
  LeadFilters,
  LeadInsert,
  LeadNote,
  LeadNoteType,
  LeadPriority,
  LeadSource,
  LeadStage,
  LeadStatus,
  LeadUpdate,
} from '@/types/leads'
import type { ServerSupabase } from '@/server/shared/require-session'
import { HIDDEN_OUTREACH_STATUSES } from '@/constants/outreach'
import type { LeadContact, PaginatedLeads } from '@/types/leads'

const LEAD_SELECT = `
  id, contact_name, company, email, phone, linkedin_url, description,
  source, service_interest, budget_range, tags, stage, status,
  priority, lead_score, assigned_to, created_by,
  last_contacted_at, next_follow_up, converted_project_id,
  created_at, updated_at,
  outreach_status, enrichment_stage, outreach_score, score_breakdown,
  email_normalized, phone_e164, domain, instagram_handle, country, industry,
  company_size, job_title, created_via, import_batch_id,
  utm_source, utm_medium, utm_campaign, utm_term, utm_content, referrer, landing_page,
  consent_marketing, consent_at, consent_source, do_not_contact, do_not_contact_reason,
  last_touch_at, last_touch_channel, touch_count, channels_touched, next_touch_at, last_inbound_at,
  segment, sub_niche, source_signal, email_status, landing_page_type, landing_page_url,
  meta_ads_count, google_rating, google_reviews_count, city, funding_stage
`

const NOTE_SELECT = `
  id, lead_id, author_id, content, note_type, created_at, updated_at,
  author:profiles!lead_notes_author_id_fkey(full_name, avatar_url)
`

const ATTACHMENT_SELECT = `
  id, lead_id, note_id, uploaded_by, file_url, storage_path, file_name,
  file_size, mime_type, created_at,
  uploader:profiles!lead_attachments_uploaded_by_fkey(full_name, avatar_url)
`

function mapLead(row: Lead): Lead {
  return {
    ...row,
    assignee_name: row.assigned_profile?.full_name ?? null,
    assignee_avatar: row.assigned_profile?.avatar_url ?? null,
  }
}

async function enrichLeadsWithProfiles(leads: Lead[]): Promise<Lead[]> {
  const profileIds = [
    ...new Set(
      leads
        .flatMap((l) => [l.assigned_to, l.created_by])
        .filter((id): id is string => Boolean(id)),
    ),
  ]

  let profileMap: Record<
    string,
    { full_name: string | null; avatar_url: string | null }
  > = {}

  if (profileIds.length > 0) {
    const serviceClient = createServiceClient()
    const { data: profiles } = await serviceClient
      .from('profiles')
      .select('id, full_name, avatar_url')
      .in('id', profileIds)

    if (profiles) {
      profileMap = Object.fromEntries(
        profiles.map((p) => [
          p.id,
          { full_name: p.full_name, avatar_url: p.avatar_url },
        ]),
      )
    }
  }

  return leads.map((lead) =>
    mapLead({
      ...lead,
      assigned_profile: lead.assigned_to
        ? (profileMap[lead.assigned_to] ?? null)
        : null,
      created_profile: lead.created_by
        ? (profileMap[lead.created_by] ?? null)
        : null,
    }),
  )
}

async function enrichLeadWithProfiles(lead: Lead): Promise<Lead> {
  const [enriched] = await enrichLeadsWithProfiles([lead])
  return enriched!
}

async function logActivity(
  supabase: ServerSupabase,
  leadId: string,
  actorId: string,
  actorName: string,
  action: LeadActivityAction,
  metadata: Record<string, unknown> = {},
) {
  const { error } = await supabase.from('lead_activity' as never).insert({
    lead_id: leadId,
    actor_id: actorId,
    actor_name: actorName,
    action,
    metadata,
  } as never)

  if (error) {
    console.error('[lead_activity]', error.message)
  }
}

function actorNameFromSession(session: {
  profile: { full_name?: string | null } | null
  user: { email?: string }
}): string {
  return session.profile?.full_name ?? session.user.email ?? 'Unknown'
}

type LeadScopeQuery = {
  or: (filters: string) => LeadScopeQuery
  not: (column: string, operator: string, value: string) => LeadScopeQuery
}

function applyLeadScope<T>(
  query: T,
  session: { role: string; user: { id: string } },
  view: 'pipeline' | 'prospects',
): T {
  let next = query as unknown as LeadScopeQuery
  if (session.role === 'member') {
    next = next.or(
      `assigned_to.eq.${session.user.id},created_by.eq.${session.user.id}`,
    )
  }
  if (view === 'pipeline' || session.role === 'member') {
    next = next.not(
      'outreach_status',
      'in',
      `(${HIDDEN_OUTREACH_STATUSES.join(',')})`,
    )
  } else {
    next = next.or('outreach_status.eq.raw,outreach_status.eq.enriched')
  }
  return next as T
}

export async function getLeads(
  filters: LeadFilters = {},
): Promise<PaginatedLeads> {
  const session = await requireSession()
  const view = filters.view ?? 'pipeline'
  if (view === 'prospects' && session.role === 'member') {
    throw new ForbiddenError('Prospects are limited to admin and manager')
  }

  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 50))
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1
  const supabase = await createClient()

  let query = supabase
    .from('leads')
    .select(LEAD_SELECT, { count: 'exact' })

  query = applyLeadScope(query, session, view)

  if (filters.stage) query = query.eq('stage', filters.stage as LeadStage)
  if (filters.priority)
    query = query.eq('priority', filters.priority as LeadPriority)
  if (filters.status) query = query.eq('status', filters.status as LeadStatus)
  if (filters.assigned_to === 'unassigned') {
    query = query.is('assigned_to', null)
  } else if (filters.assigned_to) {
    query = query.eq('assigned_to', filters.assigned_to)
  }
  if (filters.outreachStatus) {
    query = query.eq('outreach_status', filters.outreachStatus)
  }
  if (filters.minScore != null) {
    query = query.gte('outreach_score', filters.minScore)
  }
  if (filters.maxScore != null) {
    query = query.lte('outreach_score', filters.maxScore)
  }
  if (filters.batch) query = query.eq('import_batch_id', filters.batch)
  if (filters.country) query = query.eq('country', filters.country)
  if (filters.source) query = query.eq('source', filters.source as LeadSource)
  if (filters.search) {
    const q = filters.search.trim()
    if (q) {
      query = query.or(
        `contact_name.ilike.%${q}%,company.ilike.%${q}%,email.ilike.%${q}%,domain.ilike.%${q}%`,
      )
    }
  }

  const sort = filters.sort ?? 'updated_at'
  if (sort === 'outreach_score') {
    query = query.order('outreach_score', { ascending: false })
  } else if (sort === 'created_at') {
    query = query.order('created_at', { ascending: false })
  } else if (sort === 'last_touch_at') {
    query = query.order('last_touch_at', { ascending: false, nullsFirst: false })
  } else {
    query = query.order('updated_at', { ascending: false })
  }

  const { data, error, count } = await query.range(from, to)
  if (error) throw new SupabaseError(error.message)
  return {
    data: await enrichLeadsWithProfiles((data ?? []) as Lead[]),
    total: count ?? 0,
    page,
    pageSize,
  }
}

export async function getLeadStageCounts(
  filters: LeadFilters = {},
): Promise<Record<string, number>> {
  const session = await requireSession()
  const supabase = await createClient()
  let query = supabase.from('leads').select('stage')
  query = applyLeadScope(query, session, 'pipeline')
  if (filters.priority)
    query = query.eq('priority', filters.priority as LeadPriority)
  if (filters.status) query = query.eq('status', filters.status as LeadStatus)
  if (filters.source) query = query.eq('source', filters.source as LeadSource)
  if (filters.assigned_to === 'unassigned') {
    query = query.is('assigned_to', null)
  } else if (filters.assigned_to) {
    query = query.eq('assigned_to', filters.assigned_to)
  }
  if (filters.search) {
    const q = filters.search.trim()
    if (q) {
      query = query.or(
        `contact_name.ilike.%${q}%,company.ilike.%${q}%,email.ilike.%${q}%,domain.ilike.%${q}%`,
      )
    }
  }
  const { data, error } = await query
  if (error) throw new SupabaseError(error.message)
  const counts: Record<string, number> = {}
  for (const row of data ?? []) {
    counts[row.stage] = (counts[row.stage] ?? 0) + 1
  }
  return counts
}

export async function getLead(id: string): Promise<Lead> {
  await requireSession()
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('leads')
    .select(LEAD_SELECT)
    .eq('id', id)
    .maybeSingle()

  if (error) throw new SupabaseError(error.message)
  if (!data) throw new NotFoundError('Lead not found')
  return enrichLeadWithProfiles(data as Lead)
}

export async function createLead(input: {
  contact_name: string
  company?: string | null
  email?: string | null
  phone?: string | null
  linkedin_url?: string | null
  source?: LeadSource
  service_interest?: LeadInsert['service_interest']
  budget_range?: string | null
  tags?: string[]
  stage?: LeadStage
  status?: LeadStatus
  priority?: LeadPriority
  lead_score?: number | null
  assigned_to?: string | null
  last_contacted_at?: string | null
  next_follow_up?: string | null
  description?: string | null
  job_title?: string | null
  country?: string | null
  industry?: string | null
  domain?: string | null
}): Promise<Lead> {
  const session = await requireSession()
  const supabase = await createClient()

  const assignedTo =
    session.role === 'member' ? session.user.id : (input.assigned_to ?? null)

  const insert: LeadInsert = {
    contact_name: input.contact_name,
    company: input.company || null,
    email: input.email || null,
    phone: input.phone || null,
    linkedin_url: input.linkedin_url || null,
    source: input.source ?? 'website',
    service_interest: input.service_interest ?? null,
    budget_range: input.budget_range || null,
    tags: input.tags ?? [],
    stage: input.stage ?? 'new_lead',
    status: input.status ?? 'active',
    priority: input.priority ?? 'warm',
    lead_score: input.lead_score ?? null,
    assigned_to: assignedTo,
    created_by: session.user.id,
    created_via: 'manual',
    outreach_status: 'qualified',
    email_normalized: input.email ? input.email.trim().toLowerCase() : null,
    job_title: input.job_title || null,
    country: input.country || null,
    industry: input.industry || null,
    domain: input.domain || null,
    last_contacted_at: input.last_contacted_at || null,
    next_follow_up: input.next_follow_up || null,
    description: input.description?.trim() || null,
  }

  const { data, error } = await supabase
    .from('leads')
    .insert(insert)
    .select(LEAD_SELECT)
    .single()

  if (error) throw new SupabaseError(error.message)

  const lead = await enrichLeadWithProfiles(data as Lead)
  const { rescoreLead } = await import('@/server/scoring/scoring.server')
  await rescoreLead(lead.id)
  await logActivity(
    supabase,
    lead.id,
    session.user.id,
    actorNameFromSession(session),
    'lead_created',
    { contact_name: lead.contact_name },
  )

  return lead
}

export async function updateLead(
  id: string,
  data: Partial<LeadUpdate>,
): Promise<Lead> {
  const session = await requireSession()
  const supabase = await createClient()

  const existing = await getLead(id)

  if (session.role === 'member') {
    const owns =
      existing.assigned_to === session.user.id ||
      existing.created_by === session.user.id
    if (!owns) throw new ForbiddenError('Cannot edit this lead')
  }

  const { data: updated, error } = await supabase
    .from('leads')
    .update(data)
    .eq('id', id)
    .select(LEAD_SELECT)
    .single()

  if (error) throw new SupabaseError(error.message)

  const lead = await enrichLeadWithProfiles(updated as Lead)
  const scoreFields = [
    'job_title',
    'industry',
    'country',
    'email',
    'phone',
    'source',
    'segment',
    'meta_ads_active',
    'meta_ads_count',
    'landing_page_url',
    'landing_page_type',
    'google_rating',
    'google_reviews_count',
    'funding_stage',
    'funding_date',
    'email_status',
  ]
  if (scoreFields.some((field) => field in data)) {
    const { rescoreLead } = await import('@/server/scoring/scoring.server')
    await rescoreLead(id)
  }
  await logActivity(
    supabase,
    id,
    session.user.id,
    actorNameFromSession(session),
    'lead_updated',
    { fields: Object.keys(data) },
  )

  return lead
}

export async function updateLeadStage(
  id: string,
  newStage: LeadStage,
  oldStage: LeadStage,
): Promise<Lead> {
  const session = await requireSession()
  const existing = await getLead(id)

  if (session.role === 'member') {
    const owns =
      existing.assigned_to === session.user.id ||
      existing.created_by === session.user.id
    if (!owns) throw new ForbiddenError('Cannot move this lead')
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('leads')
    .update({ stage: newStage })
    .eq('id', id)
    .select(LEAD_SELECT)
    .single()

  if (error) throw new SupabaseError(error.message)

  const lead = await enrichLeadWithProfiles(data as Lead)
  await logActivity(
    supabase,
    id,
    session.user.id,
    actorNameFromSession(session),
    'stage_changed',
    { from: oldStage, to: newStage },
  )

  return lead
}

export async function deleteLead(id: string): Promise<void> {
  const session = await requireSession()
  const existing = await getLead(id)

  if (session.role === 'admin') {
    // ok
  } else if (
    session.role === 'manager' &&
    existing.created_by === session.user.id
  ) {
    // ok
  } else {
    throw new ForbiddenError('Only admins can delete any lead')
  }

  const supabase = await createClient()

  await logActivity(
    supabase,
    id,
    session.user.id,
    actorNameFromSession(session),
    'lead_deleted',
    { contact_name: existing.contact_name },
  )

  const { error } = await supabase.from('leads').delete().eq('id', id)
  if (error) throw new SupabaseError(error.message)
}

export async function assignLead(
  id: string,
  assignedTo: string,
  assigneeName: string,
): Promise<Lead> {
  await requireRole(['admin', 'manager'])
  const supabase = await createClient()
  const session = await requireSession()

  const { data, error } = await supabase
    .from('leads')
    .update({ assigned_to: assignedTo })
    .eq('id', id)
    .select(LEAD_SELECT)
    .single()

  if (error) throw new SupabaseError(error.message)
  if (!data) throw new NotFoundError('Lead not found')

  const lead = await enrichLeadWithProfiles(data as Lead)
  await logActivity(
    supabase,
    id,
    session.user.id,
    actorNameFromSession(session),
    'lead_assigned',
    { assigned_to: assignedTo, assignee_name: assigneeName },
  )

  return lead
}

export async function getLeadNotes(leadId: string): Promise<LeadNote[]> {
  await requireSession()
  await getLead(leadId)
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('lead_notes')
    .select(NOTE_SELECT)
    .eq('lead_id', leadId)
    .order('created_at', { ascending: true })

  if (error) throw new SupabaseError(error.message)
  return (data ?? []) as LeadNote[]
}

export async function createLeadNote(
  leadId: string,
  content: string,
  noteType: LeadNoteType = 'note',
): Promise<LeadNote> {
  const session = await requireSession()
  const lead = await getLead(leadId)

  if (session.role === 'member') {
    const owns =
      lead.assigned_to === session.user.id || lead.created_by === session.user.id
    if (!owns) throw new ForbiddenError('Cannot add notes to this lead')
  }

  if (!content.trim()) throw new ValidationError('Note content is required')

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('lead_notes')
    .insert({
      lead_id: leadId,
      author_id: session.user.id,
      content: content.trim(),
      note_type: noteType,
    })
    .select(NOTE_SELECT)
    .single()

  if (error) throw new SupabaseError(error.message)

  await logActivity(
    supabase,
    leadId,
    session.user.id,
    actorNameFromSession(session),
    'note_added',
    { note_id: (data as LeadNote).id, note_type: noteType },
  )

  return data as LeadNote
}

export async function deleteLeadNote(
  noteId: string,
  leadId: string,
): Promise<void> {
  const session = await requireSession()
  const supabase = await createClient()

  const { data: note, error: fetchError } = await supabase
    .from('lead_notes')
    .select('*')
    .eq('id', noteId)
    .eq('lead_id', leadId)
    .maybeSingle()

  if (fetchError) throw new SupabaseError(fetchError.message)
  if (!note) throw new NotFoundError('Note not found')

  if (session.role !== 'admin' && note.author_id !== session.user.id) {
    throw new ForbiddenError('Cannot delete this note')
  }

  const { error } = await supabase.from('lead_notes').delete().eq('id', noteId)
  if (error) throw new SupabaseError(error.message)

  await logActivity(
    supabase,
    leadId,
    session.user.id,
    actorNameFromSession(session),
    'note_deleted',
    { note_id: noteId },
  )
}

export async function getLeadAttachments(
  leadId: string,
): Promise<LeadAttachment[]> {
  await requireSession()
  await getLead(leadId)
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('lead_attachments')
    .select(ATTACHMENT_SELECT)
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })

  if (error) throw new SupabaseError(error.message)
  return (data ?? []) as LeadAttachment[]
}

export async function createLeadAttachment(
  leadId: string,
  data: {
    file_name: string
    file_url: string
    storage_path: string
    file_size: number
    mime_type?: string | null
    note_id?: string | null
  },
): Promise<LeadAttachment> {
  const session = await requireSession()
  await getLead(leadId)
  const { assertUploadMeta } = await import('@/lib/storage/paths')
  try {
    assertUploadMeta({ file_size: data.file_size, mime_type: data.mime_type })
  } catch (err) {
    throw new ValidationError(err instanceof Error ? err.message : 'Invalid file')
  }

  const supabase = await createClient()
  const { data: row, error } = await supabase
    .from('lead_attachments')
    .insert({
      lead_id: leadId,
      uploaded_by: session.user.id,
      file_name: data.file_name,
      file_url: data.storage_path,
      storage_path: data.storage_path,
      file_size: data.file_size,
      mime_type: data.mime_type ?? null,
      note_id: data.note_id ?? null,
    })
    .select(ATTACHMENT_SELECT)
    .single()

  if (error) throw new SupabaseError(error.message)

  await logActivity(
    supabase,
    leadId,
    session.user.id,
    actorNameFromSession(session),
    'attachment_added',
    { file_name: data.file_name },
  )

  return row as LeadAttachment
}

export async function deleteLeadAttachment(
  attachmentId: string,
  leadId: string,
): Promise<void> {
  const session = await requireSession()
  const supabase = await createClient()

  const { data: attachment, error: fetchError } = await supabase
    .from('lead_attachments')
    .select('*')
    .eq('id', attachmentId)
    .eq('lead_id', leadId)
    .maybeSingle()

  if (fetchError) throw new SupabaseError(fetchError.message)
  if (!attachment) throw new NotFoundError('Attachment not found')

  const isOwner = attachment.uploaded_by === session.user.id
  const isAdminOrManager =
    session.role === 'admin' || session.role === 'manager'
  if (!isOwner && !isAdminOrManager) {
    throw new ForbiddenError('Cannot delete this attachment')
  }

  const { error } = await supabase
    .from('lead_attachments')
    .delete()
    .eq('id', attachmentId)

  if (error) throw new SupabaseError(error.message)

  await logActivity(
    supabase,
    leadId,
    session.user.id,
    actorNameFromSession(session),
    'attachment_deleted',
    { file_name: attachment.file_name },
  )
}

export async function getLeadActivity(leadId: string): Promise<LeadActivity[]> {
  await requireSession()
  await getLead(leadId)
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('lead_activity' as never)
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })

  if (error) throw new SupabaseError(error.message)

  return ((data ?? []) as LeadActivity[]).map((row) => ({
    ...row,
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : {},
  }))
}

export async function getLeadContacts(leadId: string): Promise<LeadContact[]> {
  await getLead(leadId)
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('lead_contacts' as never)
    .select('*')
    .eq('lead_id', leadId)
    .order('is_primary', { ascending: false })
  if (error) throw new SupabaseError(error.message)
  return (data ?? []) as unknown as LeadContact[]
}

export async function createLeadContact(
  leadId: string,
  input: {
    name?: string | null
    job_title?: string | null
    email?: string | null
    phone_e164?: string | null
    linkedin_url?: string | null
    is_primary?: boolean
  },
): Promise<LeadContact> {
  const session = await requireSession()
  await getLead(leadId)
  const supabase = await createClient()
  const emailNormalized = input.email?.trim().toLowerCase() || null
  const { data, error } = await supabase
    .from('lead_contacts' as never)
    .insert({
      lead_id: leadId,
      name: input.name ?? null,
      job_title: input.job_title ?? null,
      email: input.email ?? null,
      email_normalized: emailNormalized,
      phone_e164: input.phone_e164 ?? null,
      linkedin_url: input.linkedin_url ?? null,
      is_primary: input.is_primary ?? false,
    } as never)
    .select()
    .single()
  if (error) throw new SupabaseError(error.message)
  await logActivity(
    supabase,
    leadId,
    session.user.id,
    actorNameFromSession(session),
    'contact_added',
    { contact_id: (data as { id: string }).id },
  )
  return data as unknown as LeadContact
}

export async function updateLeadContact(
  leadId: string,
  contactId: string,
  input: Partial<{
    name: string | null
    job_title: string | null
    email: string | null
    phone_e164: string | null
    linkedin_url: string | null
    is_primary: boolean
    do_not_contact: boolean
  }>,
): Promise<LeadContact> {
  await getLead(leadId)
  const supabase = await createClient()
  const payload: Record<string, unknown> = { ...input }
  if (input.email !== undefined) {
    payload.email_normalized = input.email?.trim().toLowerCase() || null
  }
  const { data, error } = await supabase
    .from('lead_contacts' as never)
    .update(payload as never)
    .eq('id', contactId)
    .eq('lead_id', leadId)
    .select()
    .single()
  if (error) throw new SupabaseError(error.message)
  return data as unknown as LeadContact
}

export async function deleteLeadContact(
  leadId: string,
  contactId: string,
): Promise<void> {
  await requireRole(['admin', 'manager'])
  await getLead(leadId)
  const supabase = await createClient()
  const { error } = await supabase
    .from('lead_contacts' as never)
    .delete()
    .eq('id', contactId)
    .eq('lead_id', leadId)
  if (error) throw new SupabaseError(error.message)
}

export async function setLeadDnc(
  leadId: string,
  enabled: boolean,
  reason?: string | null,
): Promise<Lead> {
  await requireRole(['admin', 'manager'])
  const session = await requireSession()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('leads')
    .update({
      do_not_contact: enabled,
      do_not_contact_reason: enabled ? (reason ?? null) : null,
      outreach_status: enabled ? 'do_not_contact' : 'qualified',
    })
    .eq('id', leadId)
    .select(LEAD_SELECT)
    .single()
  if (error) throw new SupabaseError(error.message)
  await logActivity(
    supabase,
    leadId,
    session.user.id,
    actorNameFromSession(session),
    'dnc_set',
    { enabled, reason: reason ?? null },
  )
  if (enabled) {
    const { addSuppression } = await import('@/server/suppression/check')
    const lead = data as Lead
    if (lead.email) {
      await addSuppression({
        type: 'email',
        value: lead.email,
        reason: 'do_not_contact',
        source: 'dnc',
        leadId,
        addedBy: session.user.id,
      })
    }
    if (lead.domain) {
      await addSuppression({
        type: 'domain',
        value: lead.domain,
        reason: 'do_not_contact',
        source: 'dnc',
        leadId,
        addedBy: session.user.id,
      })
    }
  }
  return enrichLeadWithProfiles(data as Lead)
}
