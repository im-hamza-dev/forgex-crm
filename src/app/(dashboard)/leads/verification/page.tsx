'use client'

import { useState } from 'react'
import Papa from 'papaparse'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'

export default function VerificationPage() {
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [emailCol, setEmailCol] = useState('')
  const [resultCol, setResultCol] = useState('')
  const [verifier, setVerifier] = useState('')
  const [summary, setSummary] = useState<string | null>(null)

  return (
    <DashboardShell title="Email verification">
      <h2 className="text-[20px] font-bold mb-4">Email verification</h2>
      <Button
        variant="outline"
        className="mb-4"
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
        Export unverified emails
      </Button>
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 flex flex-col gap-3">
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            Papa.parse<Record<string, string>>(file, {
              header: true,
              skipEmptyLines: true,
              complete: (result) => {
                setHeaders(result.meta.fields ?? [])
                setRows(result.data)
              },
            })
          }}
        />
        {headers.length > 0 && (
          <>
            <select
              className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px]"
              value={emailCol}
              onChange={(e) => setEmailCol(e.target.value)}
            >
              <option value="">Email column</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
            <select
              className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px]"
              value={resultCol}
              onChange={(e) => setResultCol(e.target.value)}
            >
              <option value="">Result column</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
            <input
              className="h-[36px] px-3 rounded-lg border border-[var(--color-border)] text-[13px]"
              placeholder="Verifier name"
              value={verifier}
              onChange={(e) => setVerifier(e.target.value)}
            />
            <Button
              variant="primary"
              onClick={() => {
                void fetchClient<{
                  data: { updated: number; notFound: number; byStatus: Record<string, number> }
                }>('/api/leads/verification', {
                  method: 'POST',
                  body: JSON.stringify({
                    verifier,
                    rows: rows.map((row) => ({
                      email: row[emailCol] ?? '',
                      result: row[resultCol] ?? '',
                    })),
                  }),
                })
                  .then((res) => {
                    setSummary(
                      `Updated ${res.data.updated}, not found ${res.data.notFound}`,
                    )
                    toast.success('Verification results imported')
                  })
                  .catch((err: unknown) => {
                    toast.error(err instanceof Error ? err.message : 'Import failed')
                  })
              }}
            >
              Import results
            </Button>
          </>
        )}
        {summary && <p className="text-[13px]">{summary}</p>}
      </div>
    </DashboardShell>
  )
}
