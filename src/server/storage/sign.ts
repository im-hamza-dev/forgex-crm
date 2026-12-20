import { createServiceClient } from '@/lib/supabase/service'
import { parsePublicStoragePath } from '@/lib/storage/paths'
import { requireSession } from '@/server/shared/require-session'
import { NotFoundError, ForbiddenError } from '@/server/shared/errors'

export type SignedResource =
  | 'lead_attachment'
  | 'project_file'
  | 'client_document'
  | 'outreach_screenshot'

const BUCKET: Record<SignedResource, string> = {
  lead_attachment: 'lead-attachments',
  outreach_screenshot: 'lead-attachments',
  project_file: 'project-files',
  client_document: 'client-documents',
}

export async function getSignedFileUrl(input: {
  resource: SignedResource
  id: string
  download?: boolean
}): Promise<{ url: string; expiresAt: string }> {
  const { supabase, role } = await requireSession()
  const bucket = BUCKET[input.resource]

  let storagePath: string | null = null
  let fileUrl: string | null = null

  if (input.resource === 'lead_attachment' || input.resource === 'outreach_screenshot') {
    const { data } = await supabase
      .from('lead_attachments')
      .select('id, storage_path, file_url')
      .eq('id', input.id)
      .maybeSingle()
    if (!data) throw new NotFoundError('File not found')
    storagePath = data.storage_path
    fileUrl = data.file_url
  } else if (input.resource === 'project_file') {
    if (role === 'member') throw new NotFoundError('File not found')
    const { data } = await supabase
      .from('project_files')
      .select('id, storage_path, file_url')
      .eq('id', input.id)
      .maybeSingle()
    if (!data) throw new NotFoundError('File not found')
    storagePath = data.storage_path
    fileUrl = data.file_url
  } else {
    if (role === 'member' || role === 'client') {
      throw new NotFoundError('File not found')
    }
    const { data } = await supabase
      .from('client_documents')
      .select('id, storage_path, file_url')
      .eq('id', input.id)
      .maybeSingle()
    if (!data) throw new NotFoundError('File not found')
    storagePath = data.storage_path
    fileUrl = data.file_url
  }

  const path = storagePath ?? parsePublicStoragePath(fileUrl, bucket)
  if (!path) throw new NotFoundError('File path missing')

  const service = createServiceClient()
  const { data: signed, error } = await service.storage
    .from(bucket)
    .createSignedUrl(path, 300, { download: input.download ?? false })

  if (error || !signed?.signedUrl) {
    throw new ForbiddenError('Could not sign file URL')
  }

  return {
    url: signed.signedUrl,
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  }
}

export async function signStoragePath(
  bucket: string,
  path: string,
  download = false,
): Promise<string> {
  const service = createServiceClient()
  const { data: signed, error } = await service.storage
    .from(bucket)
    .createSignedUrl(path, 300, { download })
  if (error || !signed?.signedUrl) {
    throw new ForbiddenError('Could not sign file URL')
  }
  return signed.signedUrl
}

export async function signStoredFile(
  buckets: string[],
  pathOrUrl: string | null | undefined,
  download = false,
): Promise<string | null> {
  if (!pathOrUrl) return null
  for (const bucket of buckets) {
    const path = parsePublicStoragePath(pathOrUrl, bucket) ??
      (!pathOrUrl.includes('://') ? pathOrUrl : null)
    if (!path) continue
    try {
      return await signStoragePath(bucket, path, download)
    } catch {
      // Try the next candidate bucket.
    }
  }
  return pathOrUrl.includes('://') ? pathOrUrl : null
}

export async function getPortalSignedDocumentUrl(
  documentId: string,
  download = false,
  snapshotPath?: string | null,
): Promise<{ url: string; expiresAt: string }> {
  await requireSession()
  if (snapshotPath) {
    const signedSnapshot = await signStoredFile(
      ['client-document-sends', 'client-documents'],
      snapshotPath,
      download,
    )
    if (signedSnapshot) {
      return {
        url: signedSnapshot,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      }
    }
  }

  const service = createServiceClient()
  const { data } = await service
    .from('client_documents')
    .select('id, storage_path, file_url')
    .eq('id', documentId)
    .maybeSingle()
  if (!data) throw new NotFoundError('File not found')
  const path =
    data.storage_path ?? parsePublicStoragePath(data.file_url, 'client-documents')
  if (!path) throw new NotFoundError('File path missing')
  const url = await signStoragePath('client-documents', path, download)
  return {
    url,
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  }
}
