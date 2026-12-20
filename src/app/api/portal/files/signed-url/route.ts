import { z } from 'zod'
import { getPortalSignedDocumentUrl } from '@/server/storage/sign'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok, badRequest } from '@/lib/api/responses'
import { requireSession } from '@/server/shared/require-session'
import { createServiceClient } from '@/lib/supabase/service'
import { NotFoundError } from '@/server/shared/errors'

const querySchema = z.object({
  id: z.string().uuid(),
  download: z.enum(['0', '1']).optional(),
})

export async function GET(request: Request) {
  try {
    const { user, role } = await requireSession()
    const url = new URL(request.url)
    const parsed = querySchema.safeParse({
      id: url.searchParams.get('id'),
      download: url.searchParams.get('download') ?? undefined,
    })
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Invalid query')
    }

    if (role === 'client') {
      const service = createServiceClient()
      const { data: account } = await service
        .from('client_accounts')
        .select('id')
        .eq('auth_user_id', user.id)
        .maybeSingle()
      if (!account) throw new NotFoundError('File not found')
      const { data: send } = await service
        .from('client_document_sends')
        .select('id, snapshot_storage_path, snapshot_file_url')
        .eq('document_id', parsed.data.id)
        .eq('client_account_id', account.id)
        .maybeSingle()
      if (!send) throw new NotFoundError('File not found')
      const data = await getPortalSignedDocumentUrl(
        parsed.data.id,
        parsed.data.download === '1',
        send.snapshot_storage_path ?? send.snapshot_file_url,
      )
      return ok(data)
    }

    const data = await getPortalSignedDocumentUrl(
      parsed.data.id,
      parsed.data.download === '1',
    )
    return ok(data)
  } catch (error) {
    return handleRouteError(error)
  }
}
