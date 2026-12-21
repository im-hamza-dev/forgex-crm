'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Papa from 'papaparse'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import { fetchClient } from '@/lib/api/fetch-client'
import { IMPORT_FIELDS, guessImportField, type ImportField } from '@/constants/import-fields'
import { LEAD_SOURCES } from '@/constants/lead-sources'
import { IMPORT_PRESETS } from '@/constants/import-presets'
import { LEAD_SEGMENTS } from '@/constants/lead-signals'

type CsvRow = Record<string, string>

export default function ImportLeadsPage() {
  const [step, setStep] = useState(1)
  const [filename, setFilename] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<CsvRow[]>([])
  const [mapping, setMapping] = useState<Record<string, ImportField | ''>>({})
  const [name, setName] = useState('')
  const [source, setSource] = useState('csv_import')
  const [domainMatch, setDomainMatch] = useState<'skip' | 'add_contact'>('add_contact')
  const [segment, setSegment] = useState('other')
  const [subNiche, setSubNiche] = useState('')
  const [transform, setTransform] = useState<'group_by_page' | undefined>()
  const [presetId, setPresetId] = useState('')
  const [preview, setPreview] = useState<{
    counts: Record<string, number>
    rows: { index: number; status: string; reason?: string }[]
    groupedFrom?: number
    groupedTo?: number
  } | null>(null)
  const [progress, setProgress] = useState(0)
  const [summary, setSummary] = useState<Record<string, number> | null>(null)
  const [busy, setBusy] = useState(false)

  const mappedRows = useMemo(() => {
    return rows.map((row) => {
      const mapped: Record<string, string> = {}
      for (const header of headers) {
        const field = mapping[header]
        if (field) mapped[field] = row[header] ?? ''
      }
      return mapped
    })
  }, [rows, headers, mapping])

  const onFile = (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error('CSV must be 5 MB or smaller')
      return
    }
    Papa.parse<CsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const parsed = result.data.filter((row) => Object.values(row).some(Boolean))
        if (parsed.length > 5000) {
          toast.error('CSV is limited to 5,000 rows')
          return
        }
        const cols = result.meta.fields ?? []
        setFilename(file.name)
        setHeaders(cols)
        setRows(parsed)
        setMapping(Object.fromEntries(cols.map((h) => [h, guessImportField(h)])))
        setName(`${file.name} ${new Date().toISOString().slice(0, 10)}`)
        setStep(2)
      },
    })
  }

  const runPreview = async () => {
    setBusy(true)
    try {
      const res = await fetchClient<{ data: typeof preview }>('/api/leads/import/preview', {
        method: 'POST',
        body: JSON.stringify({ rows: mappedRows, transform }),
      })
      setPreview(res.data)
      setStep(3)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Preview failed')
    } finally {
      setBusy(false)
    }
  }

  const runImport = async () => {
    setBusy(true)
    setStep(4)
    try {
      let batchId: string | undefined
      let imported = 0
      for (let i = 0; i < mappedRows.length; i += 500) {
        const chunk = mappedRows.slice(i, i + 500)
        const res = await fetchClient<{
          data: { batchId: string; imported: number; merged: number }
        }>('/api/leads/import', {
          method: 'POST',
          body: JSON.stringify({
            batchId,
            rows: chunk,
            mapping,
            totalRows: mappedRows.length,
            finalize: i + 500 >= mappedRows.length,
            options: {
              name,
              filename,
              defaultSource: source,
              assigneeMode: 'none',
              domainMatch,
              defaultSegment: segment,
              defaultSubNiche: subNiche || undefined,
              transform,
            },
          }),
        })
        batchId = res.data.batchId
        imported += res.data.imported
        setProgress(Math.round(((i + chunk.length) / mappedRows.length) * 100))
      }
      setSummary({ imported })
      toast.success('Import completed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <DashboardShell title="Import leads">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[20px] font-bold text-[var(--color-text-heading)]">CSV import</h2>
        <Link href="/leads/import/history" className="text-[13px] text-[var(--color-accent)]">
          Import history
        </Link>
      </div>

      {step === 1 && (
        <label className="flex flex-col items-center justify-center h-[220px] rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] cursor-pointer">
          <span className="text-[14px] text-[var(--color-text-body)]">Drop a CSV or click to upload</span>
          <span className="text-[12px] text-[var(--color-text-muted)] mt-1">Max 5 MB, 5,000 rows</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onFile(file)
            }}
          />
        </label>
      )}

      {step === 2 && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 flex flex-col gap-4">
          <p className="text-[13px] text-[var(--color-text-muted)]">{rows.length} rows from {filename}</p>
          <select
            className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px]"
            value={presetId}
            onChange={(e) => {
              const preset = IMPORT_PRESETS.find((p) => p.id === e.target.value)
              setPresetId(e.target.value)
              if (!preset) return
              setSource(preset.defaultSource)
              setSegment(preset.defaultSegment)
              setTransform(preset.transform)
            }}
          >
            <option value="">No preset — map columns yourself</option>
            {IMPORT_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Sample CSVs were not provided, so presets set source, segment, and transform only. Map each column below.
          </p>
          <select
            className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px]"
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
          >
            {LEAD_SEGMENTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <input
            className="h-[36px] px-3 rounded-lg border border-[var(--color-border)] text-[13px]"
            value={subNiche}
            onChange={(e) => setSubNiche(e.target.value)}
            placeholder="Sub-niche (optional)"
          />
          {headers.map((header) => (
            <div key={header} className="flex items-center gap-3">
              <span className="w-[180px] text-[13px] truncate">{header}</span>
              <select
                className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[13px]"
                value={mapping[header] ?? ''}
                onChange={(e) =>
                  setMapping((prev) => ({ ...prev, [header]: e.target.value as ImportField | '' }))
                }
              >
                <option value="">Ignore</option>
                {IMPORT_FIELDS.map((field) => (
                  <option key={field.value} value={field.value}>
                    {field.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <input
            className="h-[36px] px-3 rounded-lg border border-[var(--color-border)] text-[13px]"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Import name"
          />
          <select
            className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px]"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            <option value="csv_import">CSV import</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            className="h-[36px] px-2 rounded-lg border border-[var(--color-border)] text-[13px]"
            value={domainMatch}
            onChange={(e) => setDomainMatch(e.target.value as 'skip' | 'add_contact')}
          >
            <option value="add_contact">Domain match: add as contact</option>
            <option value="skip">Domain match: skip</option>
          </select>
          <Button variant="primary" loading={busy} onClick={() => void runPreview()}>
            Preview
          </Button>
        </div>
      )}

      {step === 3 && preview && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 flex flex-col gap-3">
          {preview.groupedFrom != null && (
            <p className="text-[13px]">
              {preview.groupedFrom} ads grouped into {preview.groupedTo} businesses
            </p>
          )}
          {Object.entries(preview.counts).map(([key, value]) => (
            <p key={key} className="text-[13px]">
              {key}: {value}
            </p>
          ))}
          <Button variant="primary" loading={busy} onClick={() => void runImport()}>
            Import
          </Button>
        </div>
      )}

      {step === 4 && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <p className="text-[13px] mb-2">Progress {progress}%</p>
          <div className="h-2 rounded-full bg-[var(--color-surface-hover)]">
            <div
              className="h-2 rounded-full bg-[var(--color-accent)]"
              style={{ width: `${progress}%` }}
            />
          </div>
          {summary && (
            <p className="text-[13px] mt-3">Imported {summary.imported} leads.</p>
          )}
        </div>
      )}
    </DashboardShell>
  )
}
