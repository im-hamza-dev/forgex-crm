'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>()
  const [data, setData] = useState<{
    campaign: { name: string; status: string }
    steps: { position: number; channel: string; body_template: string }[]
    enrollments: { id: string; status: string; lead_id: string }[]
  } | null>(null)

  const load = () => {
    void fetchClient<{ data: NonNullable<typeof data> }>(`/api/outreach/campaigns/${params.id}`)
      .then((res) => setData(res.data))
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load campaign')
      })
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  if (!data) {
    return (
      <DashboardShell title="Campaign">
        <p className="text-[13px] text-[var(--color-text-muted)]">Loading…</p>
      </DashboardShell>
    )
  }

  return (
    <DashboardShell title={data.campaign.name}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[20px] font-bold">{data.campaign.name}</h2>
        <Button
          variant="outline"
          onClick={() => {
            void fetchClient(`/api/outreach/campaigns/${params.id}`, {
              method: 'PATCH',
              body: JSON.stringify({
                status: data.campaign.status === 'active' ? 'paused' : 'active',
              }),
            }).then(() => load())
          }}
        >
          {data.campaign.status === 'active' ? 'Pause' : 'Activate'}
        </Button>
      </div>
      <div className="mb-4">
        {data.steps.map((step) => (
          <p key={step.position} className="text-[13px] mb-1">
            Step {step.position} · {step.channel}
          </p>
        ))}
      </div>
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        {data.enrollments.map((row) => (
          <p key={row.id} className="text-[13px]">
            {row.lead_id} · {row.status}
          </p>
        ))}
      </div>
    </DashboardShell>
  )
}
