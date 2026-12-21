import { createServiceClient } from '@/lib/supabase/service'
import { requireSession } from '@/server/shared/require-session'
import { renderTemplate } from '@/lib/outreach/templates'
import { checkSuppression } from '@/server/suppression/check'
import { splitName } from '@/lib/leads/normalize'
import { DEFAULT_DAILY_CAPS } from '@/constants/outreach-channels'

export async function getTodayQueue(input: {
  userId?: string
  channel?: string
  campaignId?: string
}) {
  const session = await requireSession()
  const service = createServiceClient()
  const assignee =
    session.role === 'member' ? session.user.id : input.userId || undefined

  let query = service
    .from('enrollments' as never)
    .select('*')
    .eq('status', 'active')
    .lte('next_run_at', new Date(new Date().setHours(23, 59, 59, 999)).toISOString())
    .order('next_run_at', { ascending: true })
  if (assignee) query = query.eq('assigned_to', assignee)
  if (input.campaignId) query = query.eq('campaign_id', input.campaignId)
  const { data: enrollments } = await query

  const { data: settings } = await service
    .from('outreach_settings' as never)
    .select('*')
    .eq('id', 1)
    .maybeSingle()
  const caps = {
    ...DEFAULT_DAILY_CAPS,
    ...(((settings as { daily_caps?: Record<string, number> } | null)?.daily_caps ?? {}) as Record<
      string,
      number
    >),
  }

  const startOfDay = new Date()
  startOfDay.setHours(0, 0, 0, 0)
  const { data: todayTouches } = await service
    .from('outreach_touches' as never)
    .select('channel, sent_by, status')
    .gte('sent_at', startOfDay.toISOString())
    .eq('status', 'done')
    .eq('sent_by', session.user.id)

  const counts: Record<string, number> = {}
  for (const touch of (todayTouches ?? []) as { channel: string }[]) {
    counts[touch.channel] = (counts[touch.channel] ?? 0) + 1
  }

  const items = []
  for (const enrollment of (enrollments ?? []) as Record<string, unknown>[]) {
    const { data: lead } = await service
      .from('leads')
      .select('*')
      .eq('id', enrollment.lead_id as string)
      .maybeSingle()
    if (!lead) continue
    const { data: campaign } = await service
      .from('campaigns' as never)
      .select('id, name')
      .eq('id', enrollment.campaign_id as string)
      .maybeSingle()
    const { data: steps } = await service
      .from('campaign_steps' as never)
      .select('*')
      .eq('campaign_id', enrollment.campaign_id as string)
      .order('position', { ascending: true })
    const stepList = (steps ?? []) as Record<string, unknown>[]
    const step = stepList.find((s) => s.position === enrollment.current_step)
    if (!step) continue
    if (input.channel && step.channel !== input.channel) continue

    const names = splitName(lead.contact_name)
    const rendered = renderTemplate(String(step.body_template ?? ''), {
      first_name: names.first,
      last_name: names.last,
      full_name: lead.contact_name,
      company: lead.company,
      job_title: lead.job_title,
      domain: lead.domain,
      industry: lead.industry,
      country: lead.country,
      sender_first_name: splitName(session.profile?.full_name).first,
      sender_name: session.profile?.full_name,
      custom_line: (lead as { custom_line?: string }).custom_line,
      custom_line_status: (lead as { custom_line_status?: string }).custom_line_status,
      signal: (lead as { source_signal?: string }).source_signal,
      round: (lead as { funding_stage?: string }).funding_stage,
      ad_count: (lead as { meta_ads_count?: number }).meta_ads_count,
      city: (lead as { city?: string }).city,
      sub_niche: (lead as { sub_niche?: string }).sub_niche,
    })
    const subject = step.subject_template
      ? renderTemplate(String(step.subject_template), {
          first_name: names.first,
          company: lead.company,
          custom_line: (lead as { custom_line?: string }).custom_line,
          custom_line_status: (lead as { custom_line_status?: string }).custom_line_status,
        })
      : { text: '', missing: [] as string[] }

    const suppression = await checkSuppression({
      email: lead.email,
      domain: lead.domain,
      phone: lead.phone_e164,
      channel: String(step.channel),
    })

    const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
    const { data: recent } = await service
      .from('outreach_touches' as never)
      .select('channel, sent_at')
      .eq('lead_id', lead.id)
      .eq('status', 'done')
      .gte('sent_at', since)
      .neq('channel', step.channel as string)
      .limit(1)

    items.push({
      enrollment,
      lead,
      campaign,
      step,
      stepsTotal: stepList.length,
      body: rendered.text,
      subject: subject.text,
      missing: [...rendered.missing, ...subject.missing],
      suppressed: suppression.suppressed || lead.do_not_contact,
      emailUnverified:
        step.channel === 'email' && (lead as { email_status?: string }).email_status !== 'valid',
      requireVerified:
        (settings as { require_verified_email?: boolean } | null)?.require_verified_email !== false,
      crossChannel: (recent ?? [])[0] ?? null,
      overdue: new Date(String(enrollment.next_run_at)) < startOfDay,
    })
  }

  items.sort((a, b) => Number(b.overdue) - Number(a.overdue))
  return { items, counts, caps }
}
