export type TemplateContext = {
  first_name?: string | null
  last_name?: string | null
  full_name?: string | null
  company?: string | null
  job_title?: string | null
  domain?: string | null
  industry?: string | null
  country?: string | null
  sender_first_name?: string | null
  sender_name?: string | null
  custom_line?: string | null
  custom_line_status?: string | null
  signal?: string | null
  round?: string | null
  ad_count?: string | number | null
  city?: string | null
  sub_niche?: string | null
}

const VAR_RE = /\{\{\s*([a-z_]+)(?:\|([^}]+))?\s*\}\}/g

export function renderTemplate(
  template: string,
  ctx: TemplateContext,
): { text: string; missing: string[] } {
  const missing: string[] = []
  const text = template.replace(VAR_RE, (_match, key: string, fallback?: string) => {
    if (key === 'custom_line' && ctx.custom_line_status !== 'approved') {
      missing.push('custom_line')
      return ''
    }
    const raw = ctx[key as keyof TemplateContext]
    const value = raw == null ? '' : String(raw).trim()
    if (value) return value
    if (fallback) return fallback
    missing.push(key)
    return ''
  })
  return { text, missing: [...new Set(missing)] }
}

export function skipWeekend(from: Date, delayDays: number): Date {
  const next = new Date(from)
  next.setDate(next.getDate() + delayDays)
  while (next.getDay() === 0 || next.getDay() === 6) {
    next.setDate(next.getDate() + 1)
  }
  return next
}
