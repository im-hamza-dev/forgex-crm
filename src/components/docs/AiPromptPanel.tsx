'use client'

import { useState } from 'react'
import { Check, ChevronDown, ChevronUp, Copy, Wand2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui'
import { DOCS_AI_PROMPT } from '@/constants/docs-ai-prompt'
import { InvalidDocInsertError, sanitizeDocInsert } from '@/lib/docs/sanitize'

interface AiPromptPanelProps {
  onInsert: (markdown: string) => void
}

export function AiPromptPanel({ onInsert }: AiPromptPanelProps) {
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [paste, setPaste] = useState('')

  const handleCopy = async () => {
    await navigator.clipboard.writeText(DOCS_AI_PROMPT)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  const handleInsert = () => {
    try {
      const markdown = sanitizeDocInsert(paste)
      onInsert(markdown)
      setPaste('')
      toast.success('Inserted into the editor.')
    } catch (error) {
      const message =
        error instanceof InvalidDocInsertError
          ? error.message
          : "That content couldn't be read. Paste Markdown, or valid legacy TipTap JSON."
      toast.error(message)
    }
  }

  return (
    <div
      className="rounded-xl border p-4 flex flex-col gap-3"
      style={{
        borderColor: 'var(--color-border)',
        background: 'var(--color-surface)',
      }}
    >
      <div className="flex items-center gap-2">
        <Wand2 size={14} style={{ color: 'var(--color-accent)' }} />
        <p
          className="text-[12px] font-semibold"
          style={{ color: 'var(--color-text-heading)' }}
        >
          AI Formatting
        </p>
      </div>
      <p
        className="text-[11px] leading-relaxed"
        style={{ color: 'var(--color-text-muted)' }}
      >
        Copy this prompt into any AI, then paste the Markdown response below and
        insert it into the editor.
      </p>
      <div
        className="rounded-lg border overflow-hidden"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div
          className="flex items-center justify-between px-3 py-2 border-b"
          style={{
            borderColor: 'var(--color-border)',
            background: 'var(--color-surface-hover)',
          }}
        >
          <span
            className="text-[10px] font-semibold uppercase tracking-[0.06em]"
            style={{ color: 'var(--color-text-muted)' }}
          >
            System Prompt
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded hover:bg-[var(--color-border)] transition-colors"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {expanded ? (
                <>
                  <ChevronUp size={10} /> Hide
                </>
              ) : (
                <>
                  <ChevronDown size={10} /> Preview
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className={cn(
                'flex items-center gap-1 text-[11px] px-2 py-0.5 rounded transition-colors font-medium',
                copied
                  ? 'text-[var(--color-success)]'
                  : 'text-[var(--color-accent)] hover:bg-[var(--color-accent-subtle)]',
              )}
            >
              {copied ? (
                <>
                  <Check size={10} /> Copied!
                </>
              ) : (
                <>
                  <Copy size={10} /> Copy
                </>
              )}
            </button>
          </div>
        </div>
        {expanded && (
          <pre
            className="text-[10px] p-3 overflow-auto max-h-[200px] leading-relaxed whitespace-pre-wrap"
            style={{
              color: 'var(--color-text-secondary)',
              background: 'var(--color-page)',
              fontFamily: 'monospace',
            }}
          >
            {DOCS_AI_PROMPT}
          </pre>
        )}
      </div>
      <textarea
        value={paste}
        onChange={(e) => setPaste(e.target.value)}
        placeholder="Paste Markdown or legacy TipTap JSON"
        className="w-full min-h-[96px] rounded-lg border px-2.5 py-2 text-[12px] outline-none focus:border-[var(--color-accent)]"
        style={{
          borderColor: 'var(--color-border)',
          background: 'var(--color-page)',
          color: 'var(--color-text-body)',
        }}
      />
      <button
        type="button"
        onClick={handleInsert}
        disabled={!paste.trim()}
        className="h-[32px] rounded-lg text-[12px] font-medium disabled:opacity-50"
        style={{
          background: 'var(--color-accent)',
          color: 'var(--color-accent-fg, #fff)',
        }}
      >
        Insert into editor
      </button>
    </div>
  )
}
