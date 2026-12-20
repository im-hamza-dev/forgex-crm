'use client'

import { useEffect, useState } from 'react'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { DEFAULT_DAILY_CAPS, OUTREACH_CHANNELS } from '@/constants/outreach-channels'

export function OutreachSettingsPanel() {
  const [caps, setCaps] = useState<Record<string, number>>(DEFAULT_DAILY_CAPS)
  const [warmup, setWarmup] = useState(true)
  const [requireVerified, setRequireVerified] = useState(true)

  useEffect(() => {
    void fetchClient<{
      data: {
        daily_caps?: Record<string, number>
        warmup_enabled?: boolean
        require_verified_email?: boolean
      } | null
    }>('/api/outreach/settings')
      .then((res) => {
        if (res.data?.daily_caps) setCaps({ ...DEFAULT_DAILY_CAPS, ...res.data.daily_caps })
        if (res.data?.warmup_enabled != null) setWarmup(res.data.warmup_enabled)
        if (res.data?.require_verified_email != null) {
          setRequireVerified(res.data.require_verified_email)
        }
      })
      .catch(() => undefined)
  }, [])

  return (
    <div>
      <h3 className="text-[16px] font-bold mb-5">Outreach</h3>
      {OUTREACH_CHANNELS.map((channel) => (
        <label key={channel} className="flex items-center justify-between mb-2 text-[13px]">
          {channel}
          <input
            type="number"
            className="w-[80px] h-[32px] px-2 rounded-lg border border-[var(--color-border)]"
            value={caps[channel] ?? 0}
            onChange={(e) =>
              setCaps((prev) => ({ ...prev, [channel]: Number(e.target.value) }))
            }
          />
        </label>
      ))}
      <label className="flex items-center gap-2 text-[13px] mb-2">
        <input type="checkbox" checked={warmup} onChange={(e) => setWarmup(e.target.checked)} />
        Warm-up enabled
      </label>
      <label className="flex items-center gap-2 text-[13px] mb-4">
        <input
          type="checkbox"
          checked={requireVerified}
          onChange={(e) => setRequireVerified(e.target.checked)}
        />
        Require verified email for email steps
      </label>
      <Button
        variant="primary"
        onClick={() => {
          void fetchClient('/api/outreach/settings', {
            method: 'POST',
            body: JSON.stringify({
              daily_caps: caps,
              warmup_enabled: warmup,
              require_verified_email: requireVerified,
            }),
          })
            .then(() => toast.success('Outreach settings saved'))
            .catch((err: unknown) => {
              toast.error(err instanceof Error ? err.message : 'Save failed')
            })
        }}
      >
        Save
      </Button>
    </div>
  )
}
