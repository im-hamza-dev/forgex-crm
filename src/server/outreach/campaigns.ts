import { createServiceClient } from '@/lib/supabase/service'
import { requireRole, requireSession } from '@/server/shared/require-session'
import { NotFoundError, ValidationError } from '@/server/shared/errors'

export async function listCampaigns() {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  const { data } = await service
    .from('campaigns' as never)
    .select('*')
    .order('created_at', { ascending: false })
  return data ?? []
}

export async function getCampaign(id: string) {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  const { data: campaign } = await service
    .from('campaigns' as never)
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (!campaign) throw new NotFoundError('Campaign not found')
  const { data: steps } = await service
    .from('campaign_steps' as never)
    .select('*')
    .eq('campaign_id', id)
    .order('position', { ascending: true })
  const { data: enrollments } = await service
    .from('enrollments' as never)
    .select('*')
    .eq('campaign_id', id)
    .order('enrolled_at', { ascending: false })
  return { campaign, steps: steps ?? [], enrollments: enrollments ?? [] }
}

export async function saveCampaign(input: {
  id?: string
  name: string
  description?: string | null
  steps: {
    channel: string
    delay_days: number
    subject_template?: string | null
    body_template: string
  }[]
}) {
  const session = await requireRole(['admin', 'manager'])
  if (!input.name.trim()) throw new ValidationError('Name is required')
  if (input.steps.length === 0) throw new ValidationError('Add at least one step')
  const service = createServiceClient()

  let campaignId = input.id
  if (campaignId) {
    await service
      .from('campaigns' as never)
      .update({
        name: input.name,
        description: input.description ?? null,
        updated_at: new Date().toISOString(),
      } as never)
      .eq('id', campaignId)
    await service.from('campaign_steps' as never).delete().eq('campaign_id', campaignId)
  } else {
    const { data, error } = await service
      .from('campaigns' as never)
      .insert({
        name: input.name,
        description: input.description ?? null,
        created_by: session.user.id,
      } as never)
      .select('id')
      .single()
    if (error || !data) throw new ValidationError(error?.message ?? 'Could not create campaign')
    campaignId = (data as { id: string }).id
  }

  await service.from('campaign_steps' as never).insert(
    input.steps.map((step, index) => ({
      campaign_id: campaignId,
      position: index + 1,
      channel: step.channel,
      delay_days: step.delay_days,
      subject_template: step.subject_template ?? null,
      body_template: step.body_template,
    })) as never,
  )

  return getCampaign(campaignId!)
}

export async function setCampaignStatus(id: string, status: string) {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  await service
    .from('campaigns' as never)
    .update({ status, updated_at: new Date().toISOString() } as never)
    .eq('id', id)
  return getCampaign(id)
}

export async function getOutreachSettings() {
  await requireSession()
  const service = createServiceClient()
  const { data } = await service.from('outreach_settings' as never).select('*').eq('id', 1).maybeSingle()
  return data
}

export async function saveOutreachSettings(input: {
  daily_caps?: Record<string, number>
  warmup_enabled?: boolean
  warmup_start?: string | null
  require_verified_email?: boolean
}) {
  const session = await requireRole(['admin'])
  const service = createServiceClient()
  await service
    .from('outreach_settings' as never)
    .update({
      ...input,
      updated_by: session.user.id,
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', 1)
  return getOutreachSettings()
}
