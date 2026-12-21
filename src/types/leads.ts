import type { Database } from './database.types'

export type Lead = Database['public']['Tables']['leads']['Row'] & {
  assigned_profile?: { full_name: string | null; avatar_url: string | null } | null
  created_profile?: { full_name: string | null; avatar_url: string | null } | null
  /** Denormalized for table/card helpers */
  assignee_name?: string | null
  assignee_avatar?: string | null
  outreach_status?: string
  outreach_score?: number
  created_via?: string
  job_title?: string | null
  country?: string | null
  industry?: string | null
  domain?: string | null
  do_not_contact?: boolean
  do_not_contact_reason?: string | null
  utm_source?: string | null
  utm_medium?: string | null
  utm_campaign?: string | null
  consent_marketing?: boolean | null
  score_breakdown?: { rule: string; points: number }[] | null
  import_batch_id?: string | null
  segment?: string | null
  sub_niche?: string | null
  source_signal?: string | null
  email_status?: string | null
  landing_page_type?: string | null
  landing_page_url?: string | null
  meta_ads_count?: number | null
  google_rating?: number | null
  google_reviews_count?: number | null
  city?: string | null
  funding_stage?: string | null
  custom_line?: string | null
  custom_line_status?: string | null
}

export type LeadInsert = Database['public']['Tables']['leads']['Insert']
export type LeadUpdate = Database['public']['Tables']['leads']['Update']

export type LeadNote = Database['public']['Tables']['lead_notes']['Row'] & {
  author?: { full_name: string | null; avatar_url: string | null } | null
}

export type LeadAttachment =
  Database['public']['Tables']['lead_attachments']['Row'] & {
    uploader?: { full_name: string | null; avatar_url: string | null } | null
  }

export type LeadActivityAction =
  | 'lead_created'
  | 'stage_changed'
  | 'note_added'
  | 'note_deleted'
  | 'attachment_added'
  | 'attachment_deleted'
  | 'lead_assigned'
  | 'lead_updated'
  | 'lead_deleted'
  | 'outreach_status_changed'
  | 'score_updated'
  | 'contact_added'
  | 'dnc_set'

export type LeadActivity = {
  id: string
  lead_id: string
  actor_id: string | null
  actor_name: string
  action: LeadActivityAction
  metadata: Record<string, unknown>
  created_at: string
}

/** Matches public.lead_stage */
export type LeadStage = Database['public']['Enums']['lead_stage']

/** Matches public.lead_priority */
export type LeadPriority = Database['public']['Enums']['lead_priority']

/** Matches public.lead_status (active | won | lost | archived) */
export type LeadStatus = Database['public']['Enums']['lead_status']

/** Matches public.lead_source */
export type LeadSource = Database['public']['Enums']['lead_source']

/** Matches public.lead_note_type */
export type LeadNoteType = Database['public']['Enums']['lead_note_type']

export type LeadFilters = {
  stage?: string
  search?: string
  assigned_to?: string
  priority?: string
  status?: string
  page?: number
  pageSize?: number
  view?: 'pipeline' | 'prospects'
  outreachStatus?: string
  minScore?: number
  maxScore?: number
  sort?: string
  batch?: string
  country?: string
  source?: string
}

export type PaginatedLeads = {
  data: Lead[]
  total: number
  page: number
  pageSize: number
}

export type LeadContact = {
  id: string
  lead_id: string
  name: string | null
  job_title: string | null
  email: string | null
  email_normalized: string | null
  phone_e164: string | null
  linkedin_url: string | null
  is_primary: boolean
  do_not_contact: boolean
  created_at: string
}
