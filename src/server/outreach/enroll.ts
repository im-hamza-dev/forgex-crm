import { createServiceClient } from '@/lib/supabase/service'
import { requireRole } from '@/server/shared/require-session'
import { ValidationError } from '@/server/shared/errors'
import { checkSuppression } from '@/server/suppression/check'
import { skipWeekend } from '@/lib/outreach/templates'
import { notifyEnrollmentAssigned } from '@/server/notifications/notifications.server'
import { DEFAULT_DAILY_CAPS } from '@/constants/outreach-channels'

export async function previewEnroll(campaignId: string, leadIds: string[]) {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  const { data: steps } = await service
    .from('campaign_steps' as never)
    .select('channel')
    .eq('campaign_id', campaignId)
  const hasEmail = ((steps ?? []) as { channel: string }[]).some((s) => s.channel === 'email')
  const { data: leads } = await service
    .from('leads')
    .select('id, email, domain, phone_e164, outreach_status, do_not_contact, email_status')
    .in('id', leadIds)
  const { data: existing } = await service
    .from('enrollments' as never)
    .select('lead_id, status')
    .eq('campaign_id', campaignId)
    .in('status', ['active', 'paused'])

  const enrolled = new Set(((existing ?? []) as { lead_id: string }[]).map((e) => e.lead_id))
  const counts = {
    willEnroll: 0,
    skippedSuppressed: 0,
    skippedEnrolled: 0,
    skippedStatus: 0,
    emailNotVerified: 0,
  }

  for (const lead of leads ?? []) {
    if (enrolled.has(lead.id)) {
      counts.skippedEnrolled += 1
      continue
    }
    if (
      lead.do_not_contact ||
      ['replied', 'booked', 'do_not_contact', 'dead'].includes(lead.outreach_status)
    ) {
      counts.skippedStatus += 1
      continue
    }
    const suppression = await checkSuppression({
      email: lead.email,
      domain: lead.domain,
      phone: lead.phone_e164,
    })
    if (suppression.suppressed) {
      counts.skippedSuppressed += 1
      continue
    }
    if (hasEmail && lead.email_status === 'invalid') {
      counts.skippedStatus += 1
      continue
    }
    if (hasEmail && lead.email_status !== 'valid') counts.emailNotVerified += 1
    counts.willEnroll += 1
  }
  return counts
}

export async function enrollLeads(input: {
  campaignId: string
  leadIds: string[]
  assignedTo?: string | null
  roundRobinIds?: string[]
}) {
  const session = await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  const { data: campaign } = await service
    .from('campaigns' as never)
    .select('id, name, status')
    .eq('id', input.campaignId)
    .maybeSingle()
  if (!campaign) throw new ValidationError('Campaign not found')

  const { data: steps } = await service
    .from('campaign_steps' as never)
    .select('*')
    .eq('campaign_id', input.campaignId)
    .order('position', { ascending: true })
  const first = ((steps ?? []) as { delay_days: number; channel: string }[])[0]
  if (!first) throw new ValidationError('Campaign has no steps')

  const preview = await previewEnroll(input.campaignId, input.leadIds)
  const { data: leads } = await service
    .from('leads')
    .select('id, assigned_to, email, domain, phone_e164, outreach_status, do_not_contact, email_status')
    .in('id', input.leadIds)

  let enrolled = 0
  const cap = DEFAULT_DAILY_CAPS[first.channel as keyof typeof DEFAULT_DAILY_CAPS] ?? 20
  for (const lead of leads ?? []) {
    if (
      lead.do_not_contact ||
      ['replied', 'booked', 'do_not_contact', 'dead'].includes(lead.outreach_status) ||
      lead.email_status === 'invalid'
    ) {
      continue
    }
    const suppression = await checkSuppression({
      email: lead.email,
      domain: lead.domain,
      phone: lead.phone_e164,
    })
    if (suppression.suppressed) continue

    const assignee =
      input.assignedTo ??
      (input.roundRobinIds?.length
        ? input.roundRobinIds[enrolled % input.roundRobinIds.length]
        : lead.assigned_to)
    const dayOffset = Math.floor(enrolled / cap)
    const nextRun = skipWeekend(new Date(), first.delay_days + dayOffset)

    const { error } = await service.from('enrollments' as never).insert({
      campaign_id: input.campaignId,
      lead_id: lead.id,
      assigned_to: assignee ?? null,
      status: 'active',
      current_step: 1,
      next_run_at: nextRun.toISOString(),
      enrolled_by: session.user.id,
    } as never)
    if (error) continue

    await service
      .from('leads')
      .update({
        outreach_status: 'in_sequence',
        assigned_to: lead.assigned_to ?? assignee ?? null,
      } as never)
      .eq('id', lead.id)

    if (assignee) {
      await notifyEnrollmentAssigned(assignee, lead.id, (campaign as { name: string }).name)
    }
    enrolled += 1
  }

  return { enrolled, preview }
}

export async function pauseEnrollmentsForLead(leadId: string, reason: string) {
  const service = createServiceClient()
  try {
    await service
      .from('enrollments' as never)
      .update({ status: 'paused', stop_reason: reason } as never)
      .eq('lead_id', leadId)
      .eq('status', 'active')
  } catch {
    // Phase 7 tables may not exist yet.
  }
}
