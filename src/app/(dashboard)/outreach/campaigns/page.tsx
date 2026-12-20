'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { OUTREACH_CHANNELS } from '@/constants/outreach-channels'

type Campaign = { id: string; name: string; status: string; created_at: string }

export default function CampaignsPage() {
  const [rows, setRows] = useState<Campaign[]>([])
  const [name, setName] = useState('')
  const [body, setBody] = useState('Hi {{first_name|there}},')
  const [channel, setChannel] = useState('email')

  const load = () => {
    void fetchClient<{ data: Campaign[] }>('/api/outreach/campaigns')
      .then((res) => setRows(res.data))
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load campaigns')
      })
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <DashboardShell title="Campaigns">
      <h2 className="text-[20px] font-bold mb-4">Campaigns</h2>
      <p className="text-[12px] text-[var(--color-text-muted)] mb-4">
        Cold email to Canada (CASL) and Australia (Spam Act) generally needs consent or a qualifying
        exemption. Always include a working opt-out path.
      </p>
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 mb-4 flex flex-col gap-3">
        <input
          className="h-[36px] px-3 rounded-lg border border-[var(--color-border)] text-[13px]"
          placeholder="Campaign name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
          className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px]"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
        >
          {OUTREACH_CHANNELS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <textarea
          className="min-h-[100px] rounded-lg border border-[var(--color-border)] p-3 text-[13px]"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <Button
          variant="primary"
          onClick={() => {
            void fetchClient('/api/outreach/campaigns', {
              method: 'POST',
              body: JSON.stringify({
                name,
                steps: [{ channel, delay_days: 0, body_template: body, subject_template: name }],
              }),
            })
              .then(() => {
                toast.success('Campaign created')
                setName('')
                load()
              })
              .catch((err: unknown) => {
                toast.error(err instanceof Error ? err.message : 'Create failed')
              })
          }}
        >
          Create campaign
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        {rows.map((row) => (
          <Link
            key={row.id}
            href={`/outreach/campaigns/${row.id}`}
            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-[13px]"
          >
            {row.name} · {row.status}
          </Link>
        ))}
      </div>
    </DashboardShell>
  )
}
