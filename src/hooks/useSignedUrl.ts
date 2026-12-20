'use client'

import { useQuery } from '@tanstack/react-query'
import { fetchClient } from '@/lib/api/fetch-client'
import type { SignedResource } from '@/server/storage/sign'

type ApiData<T> = { data: T }

export function useSignedUrl(
  resource: SignedResource,
  id: string | null | undefined,
  download = false,
) {
  return useQuery({
    queryKey: ['signed-url', resource, id, download],
    enabled: Boolean(id),
    staleTime: 4 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const params = new URLSearchParams({
        resource,
        id: id!,
      })
      if (download) params.set('download', '1')
      const res = await fetchClient<ApiData<{ url: string; expiresAt: string }>>(
        `/api/files/signed-url?${params.toString()}`,
      )
      return res.data
    },
  })
}

export async function openSignedFile(
  resource: SignedResource,
  id: string,
): Promise<void> {
  const params = new URLSearchParams({
    resource,
    id,
    download: '1',
  })
  const res = await fetchClient<ApiData<{ url: string; expiresAt: string }>>(
    `/api/files/signed-url?${params.toString()}`,
  )
  window.open(res.data.url, '_blank', 'noopener,noreferrer')
}
