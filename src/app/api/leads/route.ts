import { z } from 'zod'
import { createLead, getLeads } from '@/server/leads/leads.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, created, badRequest } from '@/lib/api/responses'
import { LEAD_SOURCE_CREATE_SCHEMA } from '@/constants/lead-sources'

const createSchema = z.object({
  contact_name: z.string().min(1),
  company: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().optional().nullable(),
  linkedin_url: z.string().optional().nullable(),
  stage: z
    .enum([
      'new_lead',
      'contacted',
      'qualified',
      'proposal_sent',
      'negotiation',
      'won',
      'lost',
    ])
    .optional(),
  source: LEAD_SOURCE_CREATE_SCHEMA.optional(),
  priority: z.enum(['hot', 'warm', 'cold']).optional(),
  service_interest: z
    .enum([
      'saas_mvp',
      'workflow_automation',
      'custom_crm',
      'ai_agents',
      'tech_retainer',
      'other',
    ])
    .optional()
    .nullable(),
  budget_range: z.string().optional().nullable(),
  assigned_to: z.string().uuid().optional().nullable(),
  next_follow_up: z.string().optional().nullable(),
  tags: z.array(z.string()).optional(),
  lead_score: z.number().int().min(1).max(10).optional().nullable(),
  description: z.string().max(4000).optional().nullable(),
  job_title: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  industry: z.string().optional().nullable(),
  domain: z.string().optional().nullable(),
})

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const filters = {
      stage: searchParams.get('stage') ?? undefined,
      search: searchParams.get('search') ?? undefined,
      assigned_to: searchParams.get('assigned_to') ?? undefined,
      priority: searchParams.get('priority') ?? undefined,
      status: searchParams.get('status') ?? undefined,
      page: searchParams.get('page')
        ? Number(searchParams.get('page'))
        : undefined,
      pageSize: searchParams.get('pageSize')
        ? Number(searchParams.get('pageSize'))
        : undefined,
      view: (searchParams.get('view') as 'pipeline' | 'prospects' | null) ?? undefined,
      outreachStatus: searchParams.get('outreachStatus') ?? undefined,
      minScore: searchParams.get('minScore')
        ? Number(searchParams.get('minScore'))
        : undefined,
      sort: searchParams.get('sort') ?? undefined,
      maxScore: searchParams.get('maxScore')
        ? Number(searchParams.get('maxScore'))
        : undefined,
      batch: searchParams.get('batch') ?? undefined,
      country: searchParams.get('country') ?? undefined,
      source: searchParams.get('source') ?? undefined,
    }
    if (searchParams.get('counts') === 'stages') {
      const { getLeadStageCounts } = await import('@/server/leads/leads.server')
      return ok(await getLeadStageCounts(filters))
    }
    const data = await getLeads(filters)
    return ok(data)
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    const parsed = createSchema.safeParse(body)
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Invalid input')
    }

    const payload = {
      ...parsed.data,
      email: parsed.data.email === '' ? null : parsed.data.email,
    }

    const data = await createLead(payload)
    return created(data)
  } catch (error) {
    return handleRouteError(error)
  }
}
