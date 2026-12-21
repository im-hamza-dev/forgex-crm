'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { useAuth } from '@/hooks/useAuth'

type Batch = {
  id: string
  name: string
  filename: string | null
  imported_count: number
  merged_count: number
  skipped_duplicate: number
  skipped_invalid: number
  skipped_suppressed: number
  status: string
  created_at: string
}

export default function ImportHistoryPage() {
  const { profile } = useAuth()
  const [rows, setRows] = useState<Batch[]>([])

  const load = () => {
    void fetchClient<{ data: Batch[] }>('/api/leads/import')
      .then((res) => setRows(res.data))
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load history')
      })
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <DashboardShell title="Import history">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[20px] font-bold">Import history</h2>
        <Link href="/leads/import" className="text-[13px] text-[var(--color-accent)]">
          New import
        </Link>
      </div>
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="text-[11px] uppercase text-[var(--color-text-muted)]">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Imported</th>
              <th className="px-3 py-2">Merged</th>
              <th className="px-3 py-2">Skipped</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-[var(--color-border)]">
                <td className="px-3 py-2">{row.name}</td>
                <td className="px-3 py-2">{row.imported_count}</td>
                <td className="px-3 py-2">{row.merged_count}</td>
                <td className="px-3 py-2">
                  {row.skipped_duplicate + row.skipped_invalid + row.skipped_suppressed}
                </td>
                <td className="px-3 py-2">{row.status}</td>
                <td className="px-3 py-2">{new Date(row.created_at).toLocaleString()}</td>
                <td className="px-3 py-2">
                  <Link href={`/leads?view=prospects&batch=${row.id}`} className="text-[var(--color-accent)] mr-3">
                    View prospects
                  </Link>
                  {profile?.role === 'admin' && row.status !== 'deleted' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        if (!confirm('Delete unpromoted leads from this batch?')) return
                        void fetchClient(`/api/leads/import/${row.id}`, { method: 'DELETE' })
                          .then(() => {
                            toast.success('Batch deleted')
                            load()
                          })
                          .catch((err: unknown) => {
                            toast.error(err instanceof Error ? err.message : 'Delete failed')
                          })
                      }}
                    >
                      Delete batch
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardShell>
  )
}
