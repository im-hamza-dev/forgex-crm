'use client'

import { useEffect, useState } from 'react'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { OUTREACH_CHANNEL_LABELS, type OutreachChannel } from '@/constants/outreach-channels'
import { useAuth } from '@/hooks/useAuth'
import Link from 'next/link'

type QueueItem = {
  enrollment: { id: string; current_step: number; next_run_at: string }
  lead: {
    id: string
    company: string | null
    contact_name: string | null
    outreach_score: number
    email: string | null
  }
  campaign: { name: string } | null
  step: { channel: string; position: number }
  stepsTotal: number
  body: string
  subject: string
  missing: string[]
  suppressed: boolean
  emailUnverified: boolean
  requireVerified: boolean
  overdue: boolean
}

export default function OutreachPage() {
  const { profile } = useAuth()
  const [items, setItems] = useState<QueueItem[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [caps, setCaps] = useState<Record<string, number>>({})
  const [drafts, setDrafts] = useState<Record<string, { subject: string; body: string }>>({})

  const load = () => {
    void fetchClient<{
      data: { items: QueueItem[]; counts: Record<string, number>; caps: Record<string, number> }
    }>('/api/outreach/queue')
      .then((res) => {
        setItems(res.data.items)
        setCounts(res.data.counts)
        setCaps(res.data.caps)
        setDrafts(
          Object.fromEntries(
            res.data.items.map((item) => [
              item.enrollment.id,
              { subject: item.subject, body: item.body },
            ]),
          ),
        )
      })
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load queue')
      })
  }

  useEffect(() => {
    load()
  }, [])

  const act = (id: string, action: string, extra?: Record<string, unknown>) => {
    const draft = drafts[id]
    void fetchClient('/api/outreach/complete', {
      method: 'POST',
      body: JSON.stringify({
        enrollmentId: id,
        action,
        editedBody: draft?.body,
        editedSubject: draft?.subject,
        ...extra,
      }),
    })
      .then(() => {
        toast.success('Updated')
        load()
      })
      .catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Action failed')
      })
  }

  return (
    <DashboardShell title="Outreach">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[20px] font-bold">Today queue</h2>
        {(profile?.role === 'admin' || profile?.role === 'manager') && (
          <Link href="/outreach/campaigns" className="text-[13px] text-[var(--color-accent)]">
            Campaigns
          </Link>
        )}
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        {Object.entries(caps).map(([channel, cap]) => (
          <span
            key={channel}
            className="text-[12px] px-2 py-1 rounded-full border border-[var(--color-border)]"
          >
            {OUTREACH_CHANNEL_LABELS[channel as OutreachChannel] ?? channel} {counts[channel] ?? 0}/
            {cap}
          </span>
        ))}
      </div>
      {items.length === 0 && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-16 text-center">
          <p className="text-[16px] font-semibold">Queue is clear</p>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {items.map((item) => {
          const draft = drafts[item.enrollment.id] ?? { subject: item.subject, body: item.body }
          const memberBlocked =
            profile?.role === 'member' && item.emailUnverified && item.requireVerified
          return (
            <div
              key={item.enrollment.id}
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[14px] font-semibold">
                    {item.lead.company ?? item.lead.contact_name} · {item.lead.outreach_score}
                  </p>
                  <p className="text-[12px] text-[var(--color-text-muted)]">
                    {item.campaign?.name} · Step {item.step.position} of {item.stepsTotal} ·{' '}
                    {item.step.channel}
                    {item.overdue ? ' · Overdue' : ''}
                  </p>
                </div>
              </div>
              {item.emailUnverified && item.requireVerified && (
                <p className="text-[12px] px-3 py-2 rounded-lg bg-[var(--color-warning-bg)] text-[var(--color-warning)]">
                  Email not verified
                </p>
              )}
              {item.suppressed && (
                <p className="text-[12px] px-3 py-2 rounded-lg bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                  Suppressed or do not contact
                </p>
              )}
              {item.missing.length > 0 && (
                <p className="text-[12px] text-[var(--color-danger)]">
                  Missing: {item.missing.join(', ')}
                </p>
              )}
              {item.step.channel === 'email' && (
                <input
                  className="h-[36px] px-3 rounded-lg border border-[var(--color-border)] text-[13px]"
                  value={draft.subject}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [item.enrollment.id]: { ...draft, subject: e.target.value },
                    }))
                  }
                />
              )}
              <textarea
                className="min-h-[100px] rounded-lg border border-[var(--color-border)] p-3 text-[13px]"
                value={draft.body}
                onChange={(e) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [item.enrollment.id]: { ...draft, body: e.target.value },
                  }))
                }
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(draft.body)
                    toast.success('Copied')
                  }}
                >
                  Copy message
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={item.suppressed || item.missing.length > 0 || memberBlocked}
                  onClick={() => {
                    if (
                      item.emailUnverified &&
                      item.requireVerified &&
                      profile?.role !== 'member' &&
                      !confirm('Email is not verified. Mark done anyway?')
                    ) {
                      return
                    }
                    act(item.enrollment.id, 'done', {
                      overrideVerify: item.emailUnverified,
                    })
                  }}
                >
                  Done
                </Button>
                <Button size="sm" variant="outline" onClick={() => act(item.enrollment.id, 'replied')}>
                  Replied
                </Button>
                <Button size="sm" variant="outline" onClick={() => act(item.enrollment.id, 'skipped')}>
                  Skipped
                </Button>
                <Button size="sm" variant="outline" onClick={() => act(item.enrollment.id, 'bounced')}>
                  Bounced
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => act(item.enrollment.id, 'unsubscribed')}
                >
                  Unsubscribed
                </Button>
                <Button size="sm" variant="outline" onClick={() => act(item.enrollment.id, 'dnc')}>
                  Do not contact
                </Button>
                <Button size="sm" variant="outline" onClick={() => act(item.enrollment.id, 'booked')}>
                  Booked
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => act(item.enrollment.id, 'snooze', { snoozeDays: 1 })}
                >
                  Snooze 1 day
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </DashboardShell>
  )
}
