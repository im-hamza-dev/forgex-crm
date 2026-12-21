export const OUTREACH_CHANNELS = [
  'email',
  'linkedin_connect',
  'linkedin_dm',
  'linkedin_comment',
  'instagram_dm',
  'instagram_comment',
  'facebook_dm',
  'whatsapp',
  'sms',
  'call',
  'other',
] as const

export type OutreachChannel = (typeof OUTREACH_CHANNELS)[number]

export const OUTREACH_CHANNEL_LABELS: Record<OutreachChannel, string> = {
  email: 'Email',
  linkedin_connect: 'LinkedIn connect',
  linkedin_dm: 'LinkedIn DM',
  linkedin_comment: 'LinkedIn comment',
  instagram_dm: 'Instagram DM',
  instagram_comment: 'Instagram comment',
  facebook_dm: 'Facebook DM',
  whatsapp: 'WhatsApp',
  sms: 'SMS',
  call: 'Call',
  other: 'Other',
}

export const DEFAULT_DAILY_CAPS: Record<OutreachChannel, number> = {
  email: 20,
  linkedin_connect: 20,
  linkedin_dm: 30,
  instagram_dm: 20,
  facebook_dm: 20,
  whatsapp: 20,
  sms: 20,
  call: 30,
  linkedin_comment: 30,
  instagram_comment: 30,
  other: 50,
}
