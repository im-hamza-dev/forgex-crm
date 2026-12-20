'use client'

import { Download } from 'lucide-react'
import { useSignedUrl, openSignedFile } from '@/hooks/useSignedUrl'
import type { SignedResource } from '@/server/storage/sign'
import type { ViewerFile } from '@/components/ui'

interface SignedPreviewButtonProps {
  resource: SignedResource
  fileId: string
  name: string
  mimeType: string
  size?: string
  uploadedBy?: string
  className?: string
  onPreview: (file: ViewerFile) => void
}

export function SignedPreviewButton({
  resource,
  fileId,
  name,
  mimeType,
  size,
  uploadedBy,
  className,
  onPreview,
}: SignedPreviewButtonProps) {
  const query = useSignedUrl(resource, fileId)

  if (query.isLoading) {
    return (
      <span
        className="block h-4 w-32 rounded animate-pulse"
        style={{ background: 'var(--color-surface-hover)' }}
      />
    )
  }

  if (query.isError || !query.data?.url) {
    return (
      <button
        type="button"
        onClick={() => void query.refetch()}
        className="text-[12px]"
        style={{ color: 'var(--color-accent)' }}
      >
        Retry file link
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={() =>
        onPreview({
          id: fileId,
          name,
          url: query.data.url,
          mimeType,
          size,
          uploadedBy,
        })
      }
      className={className}
    >
      {name}
    </button>
  )
}

export function SignedDownloadButton({
  resource,
  fileId,
  fileName,
}: {
  resource: SignedResource
  fileId: string
  fileName: string
}) {
  return (
    <button
      type="button"
      aria-label={`Download ${fileName}`}
      className="flex items-center justify-center w-7 h-7 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-body)] transition-all"
      onClick={(e) => {
        e.stopPropagation()
        void openSignedFile(resource, fileId)
      }}
    >
      <Download size={13} />
    </button>
  )
}
