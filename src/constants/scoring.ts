export const OUTREACH_QUALIFY_THRESHOLD = 40

export const SCORE_WEIGHTS = {
  icpIndustry: 15,
  companySizeFit: 10,
  targetCountry: 10,
  decisionMaker: 15,
  managerTitle: 8,
  businessEmail: 10,
  freeEmail: -10,
  hasPhone: 5,
  hasLinkedIn: 5,
  hasDomain: 5,
  missingCompany: -10,
  replied: 30,
  booked: 40,
  bounced: -50,
} as const

export const SOURCE_SCORE: Record<string, number> = {
  website: 25,
  website_form: 25,
  cal_booking: 40,
  referral: 20,
}

export const ICP_INDUSTRIES = [
  'saas',
  'software',
  'technology',
  'fitness',
  'health',
  'wellness',
  'agency',
  'marketing',
  'professional services',
  'ecommerce',
  'e-commerce',
]

export const TARGET_COUNTRIES = [
  'us',
  'usa',
  'united states',
  'uk',
  'united kingdom',
  'ca',
  'canada',
  'au',
  'australia',
  'ae',
  'uae',
  'pk',
  'pakistan',
]

export const COMPANY_SIZE_FIT = ['1-10', '11-50', '51-200', '2-10', '11-50']

export const DECISION_MAKER_TITLES = [
  'founder',
  'owner',
  'ceo',
  'cto',
  'coo',
  'cmo',
  'head of',
  'director',
  'vp',
  'vice president',
  'president',
]

export const MANAGER_TITLES = ['manager', 'lead', 'head']

export const SEGMENT_SCORE_WEIGHTS = {
  metaAdsActive: 20,
  metaAdsCount: 5,
  weakLanding: 15,
  noBookingTool: 10,
  reviews30: 10,
  rating4: 5,
  funded90: 25,
  funded180: 10,
  accelerator6m: 15,
  earlyFunding: 10,
  emailValid: 10,
  emailRisky: -5,
  emailInvalid: -40,
} as const

export function outreachTier(score: number): 'hot' | 'warm' | 'cold' {
  if (score >= 70) return 'hot'
  if (score >= 40) return 'warm'
  return 'cold'
}
