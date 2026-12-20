import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js'

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'live.com',
  'msn.com',
])

export function normalizeEmail(value: string | null | undefined): string | null {
  if (!value) return null
  const email = value.trim().toLowerCase()
  return email.includes('@') ? email : null
}

export function normalizeDomain(
  value: string | null | undefined,
  fromEmail = false,
): string | null {
  if (!value) return null
  let raw = value.trim().toLowerCase()
  if (!raw) return null
  if (fromEmail || raw.includes('@')) {
    raw = raw.split('@')[1] ?? ''
  }
  raw = raw.replace(/^https?:\/\//, '').replace(/^www\./, '')
  raw = raw.split('/')[0] ?? ''
  raw = raw.split(':')[0] ?? ''
  if (!raw || FREE_EMAIL_DOMAINS.has(raw)) return null
  return raw
}

export function normalizePhone(
  value: string | null | undefined,
  defaultCountry: CountryCode = 'US',
): string | null {
  if (!value) return null
  const parsed = parsePhoneNumberFromString(value, defaultCountry)
  if (!parsed?.isValid()) return null
  return parsed.number
}

export function normalizeLinkedIn(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('http')) return trimmed
  return `https://www.linkedin.com/in/${trimmed.replace(/^\/+/, '')}`
}

export function normalizeInstagram(
  value: string | null | undefined,
): string | null {
  if (!value) return null
  return value.trim().replace(/^@/, '').toLowerCase() || null
}

export function splitName(value: string | null | undefined): {
  first: string
  last: string
} {
  const parts = (value ?? '').trim().split(/\s+/).filter(Boolean)
  return {
    first: parts[0] ?? '',
    last: parts.slice(1).join(' '),
  }
}
