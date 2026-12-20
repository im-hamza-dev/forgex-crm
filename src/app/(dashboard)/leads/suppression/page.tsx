'use client'

import { useEffect, useState } from 'react'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { useAuth } from '@/hooks/useAuth'

type Row = {
  id: string
  type: string
  value: string
  channel: string | null
  reason: string
  created_at: string
}

export default function SuppressionPage() {
  const { profile } = useAuth()
  const [rows, setRows] = useState<Row[]>([])
  const [paste, setPaste] = useState('')
  const [reason, setReason] = useState('manual')

  const load = () => {
    void fetchClient<{ data: Row[] }>('/api/leads/suppression')
      .then((res) => setRows(res.data))
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load suppression list')
      })
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <DashboardShell title="Suppression">
      <h2 className="text-[20px] font-bold mb-4">Suppression list</h2>
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 mb-4 flex flex-col gap-3">
        <textarea
          className="min-h-[100px] rounded-lg border border-[var(--color-border)] p-3 text-[13px]"
          placeholder="Paste emails, domains, or phones, one per line"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
        <select
          className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px] w-[220px]"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          <option value="manual">Manual</option>
          <option value="unsubscribed">Unsubscribed</option>
          <option value="bounced">Bounced</option>
          <option value="do_not_contact">Do not contact</option>
          <option value="existing_client">Existing client</option>
          <option value="competitor">Competitor</option>
        </select>
        <Button
          variant="primary"
          onClick={() => {
            const values = paste.split(/\r?\n/).map((v) => v.trim()).filter(Boolean)
            void fetchClient('/api/leads/suppression', {
              method: 'POST',
              body: JSON.stringify({ values, reason }),
            })
              .then(() => {
                toast.success('Added to suppression list')
                setPaste('')
                load()
              })
              .catch((err: unknown) => {
                toast.error(err instanceof Error ? err.message : 'Add failed')
              })
          }}
        >
          Add
        </Button>
      </div>
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="text-[11px] uppercase text-[var(--color-text-muted)]">
            <tr>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Value</th>
              <th className="px-3 py-2">Channel</th>
              <th className="px-3 py-2">Reason</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-[var(--color-border)]">
                <td className="px-3 py-2">{row.type}</td>
                <td className="px-3 py-2">{row.value}</td>
                <td className="px-3 py-2">{row.channel ?? 'all'}</td>
                <td className="px-3 py-2">{row.reason}</td>
                <td className="px-3 py-2">
                  {profile?.role === 'admin' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        if (!confirm('Remove this suppression entry?')) return
                        void fetchClient(`/api/leads/suppression/${row.id}`, { method: 'DELETE' })
                          .then(() => load())
                          .catch((err: unknown) => {
                            toast.error(err instanceof Error ? err.message : 'Remove failed')
                          })
                      }}
                    >
                      Remove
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
