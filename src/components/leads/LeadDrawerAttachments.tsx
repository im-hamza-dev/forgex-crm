'use client'

import { useRef, useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FileViewer, toast, type ViewerFile } from '@/components/ui'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import {
  useCreateLeadAttachment,
  useDeleteLeadAttachment,
  useLeadAttachments,
} from '@/hooks/useLeads'
import { canDeleteAttachment } from '@/lib/leads-permissions'
import { buildStoragePath, ALLOWED_FILE_MIMES, MAX_UPLOAD_BYTES } from '@/lib/storage/paths'
import {
  SignedDownloadButton,
  SignedPreviewButton,
} from '@/components/files/SignedFileActions'
import type { Lead } from '@/types/leads'

interface LeadDrawerAttachmentsProps {
  lead: Lead
}

function formatBytes(bytes: number | null): string {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function getFileIcon(mimeType: string | null): string {
  if (!mimeType) return '📄'
  if (mimeType.startsWith('image/')) return '🖼️'
  if (mimeType === 'application/pdf') return '📑'
  if (mimeType.includes('word') || mimeType.includes('document')) return '📝'
  if (mimeType.includes('sheet') || mimeType.includes('excel')) return '📊'
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint'))
    return '📊'
  if (mimeType.startsWith('video/')) return '🎥'
  if (mimeType.startsWith('audio/')) return '🎵'
  return '📄'
}

export function LeadDrawerAttachments({ lead }: LeadDrawerAttachmentsProps) {
  const { profile } = useAuth()
  const inputRef = useRef<HTMLInputElement>(null)
  const { data: attachments = [], isLoading } = useLeadAttachments(lead.id)
  const createAttachment = useCreateLeadAttachment()
  const deleteAttachment = useDeleteLeadAttachment()
  const [previewFile, setPreviewFile] = useState<ViewerFile | null>(null)

  const handleUpload = async (file: File) => {
    try {
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error('File must be 25 MB or smaller')
        return
      }
      if (
        file.type &&
        !ALLOWED_FILE_MIMES.includes(file.type as (typeof ALLOWED_FILE_MIMES)[number])
      ) {
        toast.error('That file type is not allowed')
        return
      }
      const supabase = createClient()
      const path = buildStoragePath('lead_attachment', lead.id, file.name)

      const { error: uploadError } = await supabase.storage
        .from('lead-attachments')
        .upload(path, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type || 'application/octet-stream',
        })

      if (uploadError) {
        console.error('[upload error]', uploadError)
        toast.error(`Upload failed: ${uploadError.message}`)
        return
      }

      await createAttachment.mutateAsync({
        leadId: lead.id,
        file_name: file.name,
        storage_path: path,
        file_size: file.size,
        mime_type: file.type || null,
      })
      toast.success('File uploaded')
    } catch (err) {
      console.error('[upload catch]', err)
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  return (
    <>
      <div className="p-5 flex flex-col gap-4">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleUpload(file)
            e.target.value = ''
          }}
        />

        <button
          type="button"
          className={cn(
            'flex items-center justify-center gap-2',
            'h-[80px] rounded-xl border-2 border-dashed',
            'border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)]',
            'cursor-pointer transition-colors w-full',
            'hover:border-[var(--color-accent)]',
            'disabled:opacity-60 disabled:cursor-not-allowed',
          )}
          onClick={() => inputRef.current?.click()}
          disabled={createAttachment.isPending}
        >
          {createAttachment.isPending && (
            <span className="w-4 h-4 rounded-full border-2 border-[var(--color-accent)] border-t-transparent animate-spin" />
          )}
          <p className="text-[13px] text-[var(--color-text-muted)]">
            {createAttachment.isPending
              ? 'Uploading…'
              : 'Drop files here or click to upload'}
          </p>
        </button>

        {isLoading && (
          <div className="flex flex-col gap-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-[52px] rounded-lg animate-pulse bg-[var(--color-surface-hover)] border border-[var(--color-border)]"
              />
            ))}
          </div>
        )}

        {!isLoading && attachments.length === 0 && (
          <p className="text-center text-[13px] text-[var(--color-text-muted)]">
            No attachments yet
          </p>
        )}

        <ul className="flex flex-col gap-2">
          {attachments.map((file) => (
            <li
              key={file.id}
              className="flex items-center gap-3 rounded-lg border border-[var(--color-border)] px-3 py-2.5 hover:bg-[var(--color-surface-hover)] transition-colors group"
            >
              <span className="text-[18px] shrink-0">
                {getFileIcon(file.mime_type)}
              </span>
              <div className="flex-1 min-w-0">
                <SignedPreviewButton
                  resource="lead_attachment"
                  fileId={file.id}
                  name={file.file_name}
                  mimeType={file.mime_type ?? 'application/octet-stream'}
                  size={
                    file.file_size
                      ? file.file_size > 1024 * 1024
                        ? `${(file.file_size / (1024 * 1024)).toFixed(1)} MB`
                        : `${Math.round(file.file_size / 1024)} KB`
                      : undefined
                  }
                  uploadedBy={file.uploader?.full_name ?? undefined}
                  onPreview={setPreviewFile}
                  className="text-[13px] font-medium text-[var(--color-text-heading)] truncate block hover:text-[var(--color-accent)] transition-colors text-left w-full"
                />
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {formatBytes(file.file_size)} ·{' '}
                  {file.uploader?.full_name ?? 'Uploader'} ·{' '}
                  {formatDistanceToNow(new Date(file.created_at), {
                    addSuffix: true,
                  })}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <SignedDownloadButton
                  resource="lead_attachment"
                  fileId={file.id}
                  fileName={file.file_name}
                />
                {canDeleteAttachment(profile, file.uploaded_by) && (
                  <button
                    type="button"
                    aria-label="Delete attachment"
                    disabled={deleteAttachment.isPending}
                    className="opacity-0 group-hover:opacity-100 flex items-center justify-center w-7 h-7 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] transition-all disabled:opacity-40"
                    onClick={() => {
                      void deleteAttachment
                        .mutateAsync({
                          leadId: lead.id,
                          attachmentId: file.id,
                        })
                        .then(() => toast.success('Attachment deleted'))
                        .catch((err: unknown) =>
                          toast.error(
                            err instanceof Error
                              ? err.message
                              : 'Failed to delete',
                          ),
                        )
                    }}
                  >
                    {deleteAttachment.isPending ? (
                      <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin block" />
                    ) : (
                      <Trash2 size={13} />
                    )}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <FileViewer
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </>
  )
}
