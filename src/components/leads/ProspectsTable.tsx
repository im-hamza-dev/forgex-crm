'use client'

import { useMemo, useState } from 'react'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { outreachTier } from '@/constants/scoring'
import { getSourceLabel } from '@/constants/lead-sources'
import { OUTREACH_STATUS_LABELS, type OutreachStatus } from '@/constants/outreach'
import type { Lead } from '@/types/leads'

export function ProspectsTable({
  leads,
  onLeadClick,
  onChanged,
  isAdmin,
}: {
  leads: Lead[]
  onLeadClick: (lead: Lead) => void
  onChanged: () => void
  isAdmin: boolean
}) {
  const [selected, setSelected] = useState<string[]>([])
  const allIds = useMemo(() => leads.map((l) => l.id), [leads])

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const run = async (action: string, extra?: Record<string, unknown>) => {
    if (selected.length === 0) {
      toast.error('Select at least one prospect')
      return
    }
    try {
      await fetchClient('/api/leads/prospects/bulk', {
        method: 'POST',
        body: JSON.stringify({ action, leadIds: selected, ...extra }),
      })
      toast.success('Updated prospects')
      setSelected([])
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void run('promote')}>
          Promote
        </Button>
        <Button size="sm" variant="outline" onClick={() => void run('dead')}>
          Mark dead
        </Button>
        <Button size="sm" variant="outline" onClick={() => void run('suppress')}>
          Add to suppression
        </Button>
        <Button size="sm" variant="outline" onClick={() => void run('rescore')}>
          Re-score
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void fetch(`/api/leads/export?view=prospects&ids=${selected.join(',')}`)
              .then(async (res) => {
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = 'prospects.csv'
                link.click()
                URL.revokeObjectURL(url)
              })
              .catch(() => toast.error('Export failed'))
          }}
        >
          Export CSV
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void fetch('/api/leads/verification/export')
              .then(async (res) => {
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = 'emails-for-verification.csv'
                link.click()
                URL.revokeObjectURL(url)
              })
              .catch(() => toast.error('Export failed'))
          }}
        >
          Export for verification
        </Button>
        {isAdmin && (
          <Button size="sm" variant="danger" onClick={() => void run('delete')}>
            Delete
          </Button>
        )}
      </div>
      <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
        <table className="w-full text-left text-[13px]">
          <thead className="text-[11px] uppercase tracking-[0.06em] text-[var(--color-text-muted)]">
            <tr>
              <th className="px-3 py-2">
                <input
                  type="checkbox"
                  checked={selected.length === allIds.length && allIds.length > 0}
                  onChange={() =>
                    setSelected(selected.length === allIds.length ? [] : allIds)
                  }
                />
              </th>
              <th className="px-3 py-2">Company</th>
              <th className="px-3 py-2">Contact</th>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Country</th>
              <th className="px-3 py-2">Source</th>
              <th className="px-3 py-2">Signal</th>
              <th className="px-3 py-2">Score</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => {
              const score = lead.outreach_score ?? 0
              const tier = outreachTier(score)
              return (
                <tr
                  key={lead.id}
                  className="border-t border-[var(--color-border)] cursor-pointer hover:bg-[var(--color-surface-hover)]"
                  onClick={() => onLeadClick(lead)}
                >
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.includes(lead.id)}
                      onChange={() => toggle(lead.id)}
                    />
                  </td>
                  <td className="px-3 py-2">{lead.company ?? '—'}</td>
                  <td className="px-3 py-2">{lead.contact_name ?? '—'}</td>
                  <td className="px-3 py-2">{lead.job_title ?? '—'}</td>
                  <td className="px-3 py-2">{lead.email ?? '—'}</td>
                  <td className="px-3 py-2">{lead.country ?? '—'}</td>
                  <td className="px-3 py-2">{getSourceLabel(lead.source)}</td>
                  <td className="px-3 py-2">{lead.source_signal ?? '—'}</td>
                  <td className="px-3 py-2" title={JSON.stringify(lead.score_breakdown ?? [])}>
                    {score} · {tier}
                  </td>
                  <td className="px-3 py-2">
                    {OUTREACH_STATUS_LABELS[(lead.outreach_status ?? 'raw') as OutreachStatus] ??
                      lead.outreach_status}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
