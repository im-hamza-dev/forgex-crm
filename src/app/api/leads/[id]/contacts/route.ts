import { z } from 'zod'
import {
  createLeadContact,
  getLeadContacts,
} from '@/server/leads/leads.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, created, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

const schema = z.object({
  name: z.string().nullable().optional(),
  job_title: z.string().nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal('')),
  phone_e164: z.string().nullable().optional(),
  linkedin_url: z.string().nullable().optional(),
  is_primary: z.boolean().optional(),
})

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    return ok(await getLeadContacts(id))
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    if (!isUuid(id)) return badRequest('Invalid id')
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Invalid input')
    }
    const data = await createLeadContact(id, {
      ...parsed.data,
      email: parsed.data.email === '' ? null : parsed.data.email,
    })
    return created(data)
  } catch (error) {
    return handleRouteError(error)
  }
}
