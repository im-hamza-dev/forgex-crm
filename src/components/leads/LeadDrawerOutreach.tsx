'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { OUTREACH_CHANNELS } from '@/constants/outreach-channels'
import type { Lead } from '@/types/leads'

export function LeadDrawerOutreach({ lead }: { lead: Lead }) {
  const [channel, setChannel] = useState('email')
  const [body, setBody] = useState('')
  const query = useQuery({
    queryKey: ['leads', lead.id, 'touches'],
    queryFn: async () => {
      const res = await fetchClient<{
        data: {
          touches: { id: string; channel: string; direction: string; message_body: string | null; sent_at: string }[]
          enrollments: { id: string; status: string; current_step: number }[]
        }
      }>(`/api/leads/${lead.id}/touches`)
      return res.data
    },
  })

  return (
    <div className="px-5 py-4 flex flex-col gap-3">
      <div className="flex flex-wrap gap-1">
        {OUTREACH_CHANNELS.map((c) => (
          <span
            key={c}
            className="text-[11px] px-2 py-1 rounded-full border border-[var(--color-border)]"
          >
            {c}
          </span>
        ))}
      </div>
      {(query.data?.enrollments ?? []).map((row) => (
        <p key={row.id} className="text-[12px] text-[var(--color-text-muted)]">
          Enrollment {row.status} · step {row.current_step}
        </p>
      ))}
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
        className="min-h-[80px] rounded-lg border border-[var(--color-border)] p-3 text-[13px]"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Paste the message you sent"
      />
      <Button
        variant="primary"
        onClick={() => {
          void fetchClient(`/api/leads/${lead.id}/touches`, {
            method: 'POST',
            body: JSON.stringify({ channel, body }),
          })
            .then(() => {
              toast.success('Touch logged')
              setBody('')
              void query.refetch()
            })
            .catch((err: unknown) => {
              toast.error(err instanceof Error ? err.message : 'Could not log touch')
            })
        }}
      >
        Log touch
      </Button>
      {(query.data?.touches ?? []).map((touch) => (
        <div key={touch.id} className="text-[13px] border-t border-[var(--color-border)] pt-2">
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {touch.channel} · {touch.direction} · {new Date(touch.sent_at).toLocaleString()}
          </p>
          <p>{touch.message_body}</p>
        </div>
      ))}
    </div>
  )
}
