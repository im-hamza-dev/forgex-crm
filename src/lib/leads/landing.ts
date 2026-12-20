import {
  BOOKING_HOSTS,
  LINKTREE_HOSTS,
  SOCIAL_HOSTS,
} from '@/constants/landing'

export type LandingClassification = {
  type:
    | 'website'
    | 'linktree'
    | 'booking_tool'
    | 'instagram'
    | 'facebook'
    | 'whatsapp'
    | 'lead_form'
    | 'none'
    | 'unknown'
  hasBookingTool: boolean
}

function hostOf(url: string): string {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`)
    return parsed.hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return url.toLowerCase()
  }
}

function hostMatches(host: string, list: string[]): boolean {
  return list.some((item) => host === item || host.endsWith(`.${item}`) || host.includes(item))
}

export function classifyLandingPage(url: string | null | undefined): LandingClassification {
  if (!url?.trim()) return { type: 'none', hasBookingTool: false }
  const host = hostOf(url.trim())
  const path = url.toLowerCase()
  if (path.includes('fb.com/forms') || path.includes('facebook.com/lead')) {
    return { type: 'lead_form', hasBookingTool: false }
  }
  if (hostMatches(host, LINKTREE_HOSTS)) return { type: 'linktree', hasBookingTool: false }
  if (hostMatches(host, BOOKING_HOSTS)) return { type: 'booking_tool', hasBookingTool: true }
  if (hostMatches(host, SOCIAL_HOSTS.instagram)) return { type: 'instagram', hasBookingTool: false }
  if (hostMatches(host, SOCIAL_HOSTS.facebook)) return { type: 'facebook', hasBookingTool: false }
  if (hostMatches(host, SOCIAL_HOSTS.whatsapp)) return { type: 'whatsapp', hasBookingTool: false }
  return { type: 'website', hasBookingTool: false }
}
