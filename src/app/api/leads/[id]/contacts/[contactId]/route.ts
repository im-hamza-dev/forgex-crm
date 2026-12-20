import { z } from 'zod'
import {
  deleteLeadContact,
  updateLeadContact,
} from '@/server/leads/leads.server'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'
import { isUuid } from '@/lib/uuid'

const schema = z.object({
  name: z.string().nullable().optional(),
  job_title: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  phone_e164: z.string().nullable().optional(),
  linkedin_url: z.string().nullable().optional(),
  is_primary: z.boolean().optional(),
  do_not_contact: z.boolean().optional(),
})

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; contactId: string }> },
) {
  try {
    const { id, contactId } = await context.params
    if (!isUuid(id) || !isUuid(contactId)) return badRequest('Invalid id')
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Invalid input')
    }
    return ok(await updateLeadContact(id, contactId, parsed.data))
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; contactId: string }> },
) {
  try {
    const { id, contactId } = await context.params
    if (!isUuid(id) || !isUuid(contactId)) return badRequest('Invalid id')
    await deleteLeadContact(id, contactId)
    return ok({ success: true })
  } catch (error) {
    return handleRouteError(error)
  }
}
