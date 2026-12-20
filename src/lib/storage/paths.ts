export type StorageKind = 'lead_attachment' | 'project_file' | 'client_document' | 'outreach_screenshot'

const MAX_FILENAME = 100

export function sanitizeFilename(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, MAX_FILENAME)
  return cleaned.length > 0 ? cleaned : 'file'
}

export function buildStoragePath(
  kind: StorageKind,
  parentId: string,
  filename: string,
): string {
  const safe = sanitizeFilename(filename)
  const id = crypto.randomUUID()
  if (kind === 'outreach_screenshot') {
    return `outreach/${parentId}/${id}-${safe}`
  }
  return `${parentId}/${id}-${safe}`
}

export function parsePublicStoragePath(
  fileUrl: string | null | undefined,
  bucket: string,
): string | null {
  if (!fileUrl) return null
  const marker = `/storage/v1/object/public/${bucket}/`
  const index = fileUrl.indexOf(marker)
  if (index === -1) {
    if (!fileUrl.includes('://') && fileUrl.includes('/')) return fileUrl
    return null
  }
  try {
    return decodeURIComponent(fileUrl.slice(index + marker.length))
  } catch {
    return fileUrl.slice(index + marker.length)
  }
}

export const ALLOWED_FILE_MIMES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
] as const

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
export const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024

export function isAllowedUploadMime(mime: string | null | undefined): boolean {
  if (!mime) return true
  return (ALLOWED_FILE_MIMES as readonly string[]).includes(mime)
}

export function assertUploadMeta(input: {
  file_size?: number | null
  mime_type?: string | null
}): void {
  if (input.file_size != null && input.file_size > MAX_UPLOAD_BYTES) {
    throw new Error('File must be 25 MB or smaller')
  }
  if (!isAllowedUploadMime(input.mime_type)) {
    throw new Error('That file type is not allowed')
  }
}
