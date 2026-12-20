'use client'

import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'

type IntakeRow = {
  id: string
  form_id: string | null
  status: string
  created_at: string
  lead_id: string | null
}

type IntegrationsData = {
  intake_url: string
  calcom_url: string
  calcom_secret_configured: boolean
  turnstile_configured: boolean
  intake_origins_configured: boolean
  recent_intake: IntakeRow[]
  capi_configured?: boolean
  capi_test_mode?: boolean
  recent_capi?: { id: string; event_name: string; status: string; created_at: string }[]
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="mb-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] mb-1.5 text-[var(--color-text-muted)]">
        {label}
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 text-[12px] px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-hover)] truncate">
          {value || 'Set NEXT_PUBLIC_APP_URL'}
        </code>
        <Button
          variant="outline"
          size="sm"
          icon={<Copy size={13} />}
          onClick={() => {
            void navigator.clipboard.writeText(value)
            toast.success('Copied')
          }}
        >
          Copy
        </Button>
      </div>
    </div>
  )
}

function Flag({ label, on }: { label: string; on: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-[var(--color-border)] last:border-0">
      <span className="text-[13px] text-[var(--color-text-body)]">{label}</span>
      <span
        className="text-[12px] font-medium"
        style={{ color: on ? 'var(--color-success)' : 'var(--color-text-muted)' }}
      >
        {on ? 'Configured' : 'Not configured'}
      </span>
    </div>
  )
}

export function IntegrationsPanel() {
  const [data, setData] = useState<IntegrationsData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void fetchClient<{ data: IntegrationsData }>('/api/settings/integrations')
      .then((res) => setData(res.data))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load integrations')
      })
  }, [])

  if (error) {
    return <p className="text-[13px] text-[var(--color-danger)]">{error}</p>
  }
  if (!data) {
    return <p className="text-[13px] text-[var(--color-text-muted)]">Loading integrations…</p>
  }

  return (
    <div>
      <h3 className="text-[16px] font-bold mb-5 text-[var(--color-text-heading)]">
        Integrations
      </h3>
      <CopyRow label="Intake URL" value={data.intake_url} />
      <CopyRow label="Cal.com webhook URL" value={data.calcom_url} />
      <div className="mb-6 rounded-lg border border-[var(--color-border)] px-3">
        <Flag label="Cal.com webhook secret" on={data.calcom_secret_configured} />
        <Flag label="Turnstile" on={data.turnstile_configured} />
        <Flag label="Intake allowed origins" on={data.intake_origins_configured} />
        <Flag label="Meta Conversions API" on={Boolean(data.capi_configured)} />
        <Flag label="CAPI test mode" on={Boolean(data.capi_test_mode)} />
      </div>
      <Button
        variant="outline"
        className="mb-6"
        onClick={() => {
          void fetchClient('/api/settings/integrations/capi-test', { method: 'POST' })
            .then(() => toast.success('Test event sent'))
            .catch((err: unknown) => {
              toast.error(err instanceof Error ? err.message : 'Test event failed')
            })
        }}
      >
        Send test event
      </Button>
      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] mb-2 text-[var(--color-text-muted)]">
        Last 20 CAPI events
      </p>
      {(data.recent_capi ?? []).length === 0 && (
        <p className="text-[13px] text-[var(--color-text-muted)] mb-6">No CAPI events yet</p>
      )}
      <div className="flex flex-col gap-2 mb-6">
        {(data.recent_capi ?? []).map((row) => (
          <div key={row.id} className="flex items-center justify-between text-[12px]">
            <span>
              {row.event_name} · {row.status}
            </span>
            <span className="text-[var(--color-text-muted)]">
              {new Date(row.created_at).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] mb-2 text-[var(--color-text-muted)]">
        Last 20 intake submissions
      </p>
      {data.recent_intake.length === 0 && (
        <p className="text-[13px] text-[var(--color-text-muted)]">No submissions yet</p>
      )}
      <div className="flex flex-col gap-2">
        {data.recent_intake.map((row) => (
          <div
            key={row.id}
            className="flex items-center justify-between text-[12px] text-[var(--color-text-body)]"
          >
            <span>
              {row.form_id ?? 'contact_page'} · {row.status}
            </span>
            <span className="text-[var(--color-text-muted)]">
              {new Date(row.created_at).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
