import {
  COMPANY_SIZE_FIT,
  DECISION_MAKER_TITLES,
  ICP_INDUSTRIES,
  MANAGER_TITLES,
  SCORE_WEIGHTS,
  SEGMENT_SCORE_WEIGHTS,
  SOURCE_SCORE,
  TARGET_COUNTRIES,
  outreachTier,
} from '@/constants/scoring'

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'live.com',
  'msn.com',
])

export type ScoreableLead = {
  industry?: string | null
  company_size?: string | null
  country?: string | null
  job_title?: string | null
  email?: string | null
  email_normalized?: string | null
  phone?: string | null
  phone_e164?: string | null
  linkedin_url?: string | null
  domain?: string | null
  company?: string | null
  source?: string | null
  outreach_status?: string | null
  segment?: string | null
  meta_ads_active?: boolean | null
  meta_ads_count?: number | null
  landing_page_type?: string | null
  has_booking_tool?: boolean | null
  google_reviews_count?: number | null
  google_rating?: number | null
  funding_date?: string | null
  accelerator_batch?: string | null
  funding_stage?: string | null
  email_status?: string | null
}

export type ScoreBreakdown = { rule: string; points: number }

export type ScoreResult = {
  score: number
  tier: 'hot' | 'warm' | 'cold'
  breakdown: ScoreBreakdown[]
}

function includesAny(value: string | null | undefined, needles: string[]): boolean {
  const hay = (value ?? '').toLowerCase()
  return needles.some((n) => hay.includes(n))
}

function emailDomain(email: string | null | undefined): string | null {
  if (!email || !email.includes('@')) return null
  return email.split('@')[1]?.toLowerCase() ?? null
}

export function scoreLead(lead: ScoreableLead): ScoreResult {
  const breakdown: ScoreBreakdown[] = []
  const add = (rule: string, points: number) => {
    if (points !== 0) breakdown.push({ rule, points })
  }

  if (includesAny(lead.industry, ICP_INDUSTRIES)) {
    add('ICP industry match', SCORE_WEIGHTS.icpIndustry)
  }
  if (includesAny(lead.company_size, COMPANY_SIZE_FIT)) {
    add('Company size fit', SCORE_WEIGHTS.companySizeFit)
  }
  if (includesAny(lead.country, TARGET_COUNTRIES)) {
    add('Target country', SCORE_WEIGHTS.targetCountry)
  }
  if (includesAny(lead.job_title, DECISION_MAKER_TITLES)) {
    add('Decision-maker title', SCORE_WEIGHTS.decisionMaker)
  } else if (includesAny(lead.job_title, MANAGER_TITLES)) {
    add('Manager-level title', SCORE_WEIGHTS.managerTitle)
  }

  const domain = emailDomain(lead.email_normalized ?? lead.email)
  const emailStatus = lead.email_status ?? 'unverified'
  if (emailStatus === 'unverified') {
    if (domain) {
      if (FREE_EMAIL_DOMAINS.has(domain)) add('Free email provider', SCORE_WEIGHTS.freeEmail)
      else add('Valid business email', SCORE_WEIGHTS.businessEmail)
    }
  } else if (emailStatus === 'valid') {
    add('Verified email', SEGMENT_SCORE_WEIGHTS.emailValid)
  } else if (emailStatus === 'catch_all' || emailStatus === 'risky') {
    add('Risky or catch-all email', SEGMENT_SCORE_WEIGHTS.emailRisky)
  } else if (emailStatus === 'invalid') {
    add('Invalid email', SEGMENT_SCORE_WEIGHTS.emailInvalid)
  }
  if (lead.phone_e164 || lead.phone) add('Has phone', SCORE_WEIGHTS.hasPhone)
  if (lead.linkedin_url) add('Has LinkedIn', SCORE_WEIGHTS.hasLinkedIn)
  if (lead.domain) add('Has domain', SCORE_WEIGHTS.hasDomain)
  if (!lead.company?.trim()) add('Missing company', SCORE_WEIGHTS.missingCompany)

  const sourcePoints = SOURCE_SCORE[lead.source ?? ''] ?? 0
  if (sourcePoints) add(`Source ${lead.source}`, sourcePoints)

  if (lead.outreach_status === 'replied') add('Replied', SCORE_WEIGHTS.replied)
  if (lead.outreach_status === 'booked') add('Booked', SCORE_WEIGHTS.booked)
  if (lead.outreach_status === 'dead') add('Bounced or dead', SCORE_WEIGHTS.bounced)

  const segment = lead.segment ?? 'other'
  if (segment === 'fitness' || segment === 'service') {
    if (lead.meta_ads_active) add('Meta ads active', SEGMENT_SCORE_WEIGHTS.metaAdsActive)
    if ((lead.meta_ads_count ?? 0) >= 5) add('Five or more Meta ads', SEGMENT_SCORE_WEIGHTS.metaAdsCount)
    if (['linktree', 'instagram', 'facebook', 'whatsapp', 'none'].includes(lead.landing_page_type ?? '')) {
      add('Weak landing page', SEGMENT_SCORE_WEIGHTS.weakLanding)
    }
    if (lead.has_booking_tool === false && lead.landing_page_type === 'website') {
      add('Website without booking tool', SEGMENT_SCORE_WEIGHTS.noBookingTool)
    }
    if ((lead.google_reviews_count ?? 0) >= 30) add('30+ Google reviews', SEGMENT_SCORE_WEIGHTS.reviews30)
    if ((lead.google_rating ?? 0) >= 4) add('Google rating 4+', SEGMENT_SCORE_WEIGHTS.rating4)
  }
  if (segment === 'saas') {
    if (lead.funding_date) {
      const days = (Date.now() - new Date(lead.funding_date).getTime()) / 86400000
      if (days <= 90) add('Funded within 90 days', SEGMENT_SCORE_WEIGHTS.funded90)
      else if (days <= 180) add('Funded within 180 days', SEGMENT_SCORE_WEIGHTS.funded180)
    }
    if (lead.accelerator_batch) add('Accelerator batch', SEGMENT_SCORE_WEIGHTS.accelerator6m)
    if (['pre_seed', 'seed', 'accelerator'].includes(lead.funding_stage ?? '')) {
      add('Early funding stage', SEGMENT_SCORE_WEIGHTS.earlyFunding)
    }
  }

  const raw = breakdown.reduce((sum, item) => sum + item.points, 0)
  const score = Math.max(0, Math.min(100, raw))
  return { score, tier: outreachTier(score), breakdown }
}
