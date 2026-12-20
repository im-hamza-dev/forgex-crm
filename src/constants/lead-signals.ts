export const LEAD_SEGMENTS = [
  { value: 'saas', label: 'SaaS' },
  { value: 'fitness', label: 'Fitness' },
  { value: 'service', label: 'Service' },
  { value: 'other', label: 'Other' },
] as const

export const EMAIL_STATUS_LABELS: Record<string, string> = {
  unverified: 'Unverified',
  valid: 'Valid',
  risky: 'Risky',
  catch_all: 'Catch-all',
  invalid: 'Invalid',
  unknown: 'Unknown',
}

export const LANDING_PAGE_LABELS: Record<string, string> = {
  website: 'Website',
  linktree: 'Link in bio',
  booking_tool: 'Booking tool',
  instagram: 'Instagram',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
  lead_form: 'Lead form',
  none: 'None',
  unknown: 'Unknown',
}

export const FUNDING_STAGE_LABELS: Record<string, string> = {
  pre_seed: 'Pre-seed',
  seed: 'Seed',
  accelerator: 'Accelerator',
  series_a: 'Series A',
  other: 'Other',
  unknown: 'Unknown',
}
