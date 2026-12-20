import {
  COMPANY_SIZE_FIT,
  DECISION_MAKER_TITLES,
  ICP_INDUSTRIES,
  MANAGER_TITLES,
  SCORE_WEIGHTS,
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
  if (domain) {
    if (FREE_EMAIL_DOMAINS.has(domain)) add('Free email provider', SCORE_WEIGHTS.freeEmail)
    else add('Valid business email', SCORE_WEIGHTS.businessEmail)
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

  const raw = breakdown.reduce((sum, item) => sum + item.points, 0)
  const score = Math.max(0, Math.min(100, raw))
  return { score, tier: outreachTier(score), breakdown }
}
