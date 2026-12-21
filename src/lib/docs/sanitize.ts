export class InvalidDocInsertError extends Error {
  constructor(message = "That content couldn't be read. Paste Markdown, or valid legacy TipTap JSON.") {
    super(message)
    this.name = 'InvalidDocInsertError'
  }
}

type JsonNode = {
  type?: unknown
  text?: unknown
  content?: unknown
  attrs?: unknown
  marks?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asNode(value: unknown): JsonNode | null {
  return isRecord(value) ? (value as JsonNode) : null
}

function textFromNode(node: JsonNode): string {
  if (typeof node.text === 'string') return node.text
  if (!Array.isArray(node.content)) return ''
  return node.content.map((child) => {
    const n = asNode(child)
    return n ? textFromNode(n) : ''
  }).join('')
}

function marksWrap(text: string, marks: unknown): string {
  if (!Array.isArray(marks) || text.length === 0) return text
  let out = text
  for (const mark of marks) {
    if (!isRecord(mark) || typeof mark.type !== 'string') continue
    if (mark.type === 'bold') out = `**${out}**`
    else if (mark.type === 'italic') out = `*${out}*`
    else if (mark.type === 'strike') out = `~~${out}~~`
    else if (mark.type === 'code') out = `\`${out}\``
    else if (mark.type === 'link' && isRecord(mark.attrs) && typeof mark.attrs.href === 'string') {
      out = `[${out}](${mark.attrs.href})`
    }
  }
  return out
}

function inlineMarkdown(nodes: unknown): string {
  if (!Array.isArray(nodes)) return ''
  return nodes
    .map((child) => {
      const n = asNode(child)
      if (!n) return ''
      if (n.type === 'text') {
        if (typeof n.text !== 'string' || n.text.length === 0) return ''
        return marksWrap(n.text, n.marks)
      }
      if (n.type === 'hardBreak') return '  \n'
      return textFromNode(n)
    })
    .join('')
}

function blockMarkdown(node: JsonNode, listIndex?: number): string {
  const type = typeof node.type === 'string' ? node.type : ''
  const children = Array.isArray(node.content) ? node.content : []

  if (type === 'doc') {
    return children
      .map((child) => {
        const n = asNode(child)
        return n ? blockMarkdown(n) : ''
      })
      .filter(Boolean)
      .join('\n\n')
  }

  if (type === 'paragraph') return inlineMarkdown(children)
  if (type === 'heading') {
    const level =
      isRecord(node.attrs) && typeof node.attrs.level === 'number'
        ? Math.min(4, Math.max(1, node.attrs.level))
        : 1
    return `${'#'.repeat(level)} ${inlineMarkdown(children)}`.trim()
  }
  if (type === 'blockquote') {
    return children
      .map((child) => {
        const n = asNode(child)
        return n ? blockMarkdown(n) : ''
      })
      .filter(Boolean)
      .join('\n')
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')
  }
  if (type === 'codeBlock') {
    return `\`\`\`\n${textFromNode(node)}\n\`\`\``
  }
  if (type === 'horizontalRule') return '---'
  if (type === 'bulletList' || type === 'orderedList' || type === 'taskList') {
    return children
      .map((child, i) => {
        const n = asNode(child)
        if (!n) return ''
        const body = Array.isArray(n.content)
          ? n.content
              .map((c) => {
                const inner = asNode(c)
                return inner ? blockMarkdown(inner) : ''
              })
              .filter(Boolean)
              .join('\n')
          : ''
        if (!body) return ''
        if (type === 'orderedList') return `${i + 1}. ${body}`
        if (type === 'taskList') {
          const checked = isRecord(n.attrs) && n.attrs.checked === true
          return `- [${checked ? 'x' : ' '}] ${body}`
        }
        return `- ${body}`
      })
      .filter(Boolean)
      .join('\n')
  }
  if (type === 'table') {
    const rows = children
      .map((row) => {
        const r = asNode(row)
        if (!r || !Array.isArray(r.content)) return ''
        const cells = r.content.map((cell) => {
          const c = asNode(cell)
          return c ? textFromNode(c).replace(/\|/g, '\\|') : ''
        })
        return `| ${cells.join(' | ')} |`
      })
      .filter(Boolean)
    if (rows.length === 0) return ''
    const cols = (rows[0]?.match(/\|/g) ?? []).length - 1
    const divider = `| ${Array.from({ length: Math.max(cols, 1) }, () => '---').join(' | ')} |`
    return [rows[0], divider, ...rows.slice(1)].join('\n')
  }
  if (type === 'listItem' || type === 'taskItem') {
    return children
      .map((child) => {
        const n = asNode(child)
        return n ? blockMarkdown(n, listIndex) : ''
      })
      .filter(Boolean)
      .join('\n')
  }

  // Unknown node: unwrap children rather than failing.
  if (children.length > 0) {
    return children
      .map((child) => {
        const n = asNode(child)
        return n ? blockMarkdown(n) : ''
      })
      .filter(Boolean)
      .join('\n\n')
  }
  return textFromNode(node)
}

function stripFences(input: string): string {
  const trimmed = input.trim()
  const fenced = trimmed.match(/^```(?:markdown|md|json)?\s*([\s\S]*?)\s*```$/i)
  return fenced?.[1]?.trim() ?? trimmed
}

function tryParseJson(input: string): unknown {
  try {
    return JSON.parse(input) as unknown
  } catch {
    return undefined
  }
}

export function sanitizeDocInsert(input: unknown): string {
  try {
    if (input == null) throw new InvalidDocInsertError()

    if (typeof input === 'string') {
      const raw = stripFences(input)
      if (!raw) throw new InvalidDocInsertError()
      if (raw.startsWith('{') || raw.startsWith('[')) {
        const parsed = tryParseJson(raw)
        if (parsed !== undefined) return sanitizeDocInsert(parsed)
      }
      return raw
    }

    if (Array.isArray(input)) {
      return sanitizeDocInsert({ type: 'doc', content: input })
    }

    if (!isRecord(input)) throw new InvalidDocInsertError()

    if (input.type === 'markdown' && typeof input.body === 'string') {
      const body = input.body.trim()
      if (!body) throw new InvalidDocInsertError()
      return body
    }

    if (input.type === 'doc' || Array.isArray(input.content) || typeof input.type === 'string') {
      const markdown = blockMarkdown(input as JsonNode).trim()
      if (!markdown) throw new InvalidDocInsertError()
      return markdown
    }

    throw new InvalidDocInsertError()
  } catch (error) {
    if (error instanceof InvalidDocInsertError) throw error
    throw new InvalidDocInsertError()
  }
}
