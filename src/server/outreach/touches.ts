import { createServiceClient } from '@/lib/supabase/service'
import { requireRole, requireSession } from '@/server/shared/require-session'
import { ForbiddenError, NotFoundError, ValidationError } from '@/server/shared/errors'
import { skipWeekend } from '@/lib/outreach/templates'
import { addSuppression } from '@/server/suppression/check'
import { rescoreLead } from '@/server/scoring/scoring.server'
import { notifyLeadReplied } from '@/server/notifications/notifications.server'
import { getLead } from '@/server/leads/leads.server'

async function assertLeadAccess(leadId: string) {
  const session = await requireSession()
  const lead = await getLead(leadId)
  if (
    session.role === 'member' &&
    lead.assigned_to !== session.user.id &&
    lead.created_by !== session.user.id
  ) {
    throw new ForbiddenError()
  }
  return { session, lead }
}

export async function listLeadTouches(leadId: string) {
  await assertLeadAccess(leadId)
  const service = createServiceClient()
  const { data } = await service
    .from('outreach_touches' as never)
    .select('*')
    .eq('lead_id', leadId)
    .order('sent_at', { ascending: false })
  const { data: enrollments } = await service
    .from('enrollments' as never)
    .select('*')
    .eq('lead_id', leadId)
    .order('enrolled_at', { ascending: false })
  return { touches: data ?? [], enrollments: enrollments ?? [] }
}

export async function logTouch(input: {
  leadId: string
  channel: string
  direction?: string
  subject?: string | null
  body?: string | null
  outcome?: string | null
  notes?: string | null
  externalUrl?: string | null
}) {
  const { session } = await assertLeadAccess(input.leadId)
  if (!input.body?.trim() && input.channel !== 'call') {
    throw new ValidationError('Message is required')
  }
  const service = createServiceClient()
  const { data, error } = await service
    .from('outreach_touches' as never)
    .insert({
      lead_id: input.leadId,
      channel: input.channel,
      direction: input.direction ?? 'outbound',
      message_subject: input.subject ?? null,
      message_body: input.body ?? null,
      sent_by: session.user.id,
      outcome: input.outcome ?? null,
      notes: input.notes ?? null,
      external_url: input.externalUrl ?? null,
      status: 'done',
    } as never)
    .select('*')
    .single()
  if (error) throw new ValidationError(error.message)
  return data
}

export async function completeQueueItem(input: {
  enrollmentId: string
  action: 'done' | 'replied' | 'skipped' | 'bounced' | 'unsubscribed' | 'dnc' | 'booked' | 'snooze'
  editedBody?: string
  editedSubject?: string
  notes?: string
  outcome?: string
  snoozeDays?: number
  overrideCap?: boolean
  overrideVerify?: boolean
}) {
  const session = await requireSession()
  const service = createServiceClient()
  const { data: enrollment } = await service
    .from('enrollments' as never)
    .select('*')
    .eq('id', input.enrollmentId)
    .maybeSingle()
  if (!enrollment) throw new NotFoundError('Enrollment not found')
  const row = enrollment as Record<string, unknown>
  if (session.role === 'member' && row.assigned_to !== session.user.id) {
    throw new ForbiddenError()
  }

  const { data: lead } = await service.from('leads').select('*').eq('id', row.lead_id as string).single()
  const { data: steps } = await service
    .from('campaign_steps' as never)
    .select('*')
    .eq('campaign_id', row.campaign_id as string)
    .order('position', { ascending: true })
  const stepList = (steps ?? []) as Record<string, unknown>[]
  const step = stepList.find((s) => s.position === row.current_step)
  if (!lead || !step) throw new NotFoundError('Queue item is incomplete')

  if (input.action === 'snooze') {
    const next = skipWeekend(new Date(), input.snoozeDays ?? 1)
    await service
      .from('enrollments' as never)
      .update({ next_run_at: next.toISOString() } as never)
      .eq('id', input.enrollmentId)
    return { ok: true }
  }

  if (input.action === 'done') {
    if ((input.editedBody ?? '').length === 0 && !input.editedBody) {
      // body can be pre-rendered; empty is allowed only if provided
    }
    const { data: settings } = await service
      .from('outreach_settings' as never)
      .select('*')
      .eq('id', 1)
      .maybeSingle()
    const requireVerified =
      (settings as { require_verified_email?: boolean } | null)?.require_verified_email !== false
    if (
      step.channel === 'email' &&
      requireVerified &&
      (lead as { email_status?: string }).email_status !== 'valid'
    ) {
      if (session.role === 'member' || !input.overrideVerify) {
        throw new ValidationError('Email not verified')
      }
    }
  }

  const status = input.action === 'skipped' ? 'skipped' : 'done'
  await service.from('outreach_touches' as never).insert({
    lead_id: lead.id,
    channel: step.channel,
    direction: input.action === 'replied' ? 'inbound' : 'outbound',
    message_subject: input.editedSubject ?? step.subject_template,
    message_body: input.editedBody ?? step.body_template,
    sent_by: session.user.id,
    status,
    outcome:
      input.action === 'replied'
        ? (input.outcome ?? 'replied')
        : input.action === 'bounced'
          ? 'bounced'
          : input.action === 'unsubscribed'
            ? 'unsubscribed'
            : input.action === 'booked'
              ? 'booked'
              : null,
    enrollment_id: input.enrollmentId,
    step_id: step.id,
    notes: input.notes ?? null,
  } as never)

  if (input.action === 'done' || input.action === 'skipped') {
    const nextStep = stepList.find((s) => s.position === Number(row.current_step) + 1)
    if (!nextStep) {
      await service
        .from('enrollments' as never)
        .update({ status: 'completed', completed_at: new Date().toISOString() } as never)
        .eq('id', input.enrollmentId)
    } else {
      const nextRun = skipWeekend(new Date(), Number(nextStep.delay_days ?? 0))
      await service
        .from('enrollments' as never)
        .update({
          current_step: nextStep.position,
          next_run_at: nextRun.toISOString(),
        } as never)
        .eq('id', input.enrollmentId)
    }
  }

  if (input.action === 'replied') {
    await service
      .from('enrollments' as never)
      .update({ status: 'replied', stop_reason: 'replied' } as never)
      .eq('id', input.enrollmentId)
    await service
      .from('enrollments' as never)
      .update({ status: 'paused', stop_reason: 'replied' } as never)
      .eq('lead_id', lead.id)
      .eq('status', 'active')
    await service
      .from('leads')
      .update({
        outreach_status: 'replied',
        last_inbound_at: new Date().toISOString(),
        stage: lead.stage === 'new_lead' ? 'contacted' : lead.stage,
      } as never)
      .eq('id', lead.id)
    await rescoreLead(lead.id)
    const recipients = [lead.assigned_to].filter((id): id is string => Boolean(id))
    await notifyLeadReplied(recipients, lead.id, lead.contact_name ?? lead.email ?? 'Lead')
  }

  if (input.action === 'bounced' && lead.email) {
    await addSuppression({
      type: 'email',
      value: lead.email,
      channel: 'email',
      reason: 'bounced',
      leadId: lead.id,
      addedBy: session.user.id,
    })
    await service
      .from('enrollments' as never)
      .update({ status: 'stopped', stop_reason: 'bounced' } as never)
      .eq('id', input.enrollmentId)
  }

  if (input.action === 'unsubscribed' && lead.email) {
    await addSuppression({
      type: 'email',
      value: lead.email,
      channel: 'email',
      reason: 'unsubscribed',
      leadId: lead.id,
      addedBy: session.user.id,
    })
  }

  if (input.action === 'dnc') {
    if (lead.email) {
      await addSuppression({
        type: 'email',
        value: lead.email,
        reason: 'do_not_contact',
        leadId: lead.id,
        addedBy: session.user.id,
      })
    }
    await service
      .from('leads')
      .update({ do_not_contact: true, outreach_status: 'do_not_contact' } as never)
      .eq('id', lead.id)
    await service
      .from('enrollments' as never)
      .update({ status: 'stopped', stop_reason: 'do_not_contact' } as never)
      .eq('lead_id', lead.id)
  }

  if (input.action === 'booked') {
    await service
      .from('leads')
      .update({ outreach_status: 'booked' } as never)
      .eq('id', lead.id)
    await service
      .from('enrollments' as never)
      .update({ status: 'stopped', stop_reason: 'booked' } as never)
      .eq('lead_id', lead.id)
  }

  return { ok: true }
}

export async function deleteTouch(id: string) {
  await requireRole(['admin'])
  const service = createServiceClient()
  await service.from('outreach_touches' as never).delete().eq('id', id)
}
