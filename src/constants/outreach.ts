export const HIDDEN_OUTREACH_STATUSES = ['raw', 'enriched'] as const

export type OutreachStatus =
  | 'raw'
  | 'enriched'
  | 'qualified'
  | 'in_sequence'
  | 'replied'
  | 'booked'
  | 'nurture'
  | 'dead'
  | 'do_not_contact'

export const OUTREACH_STATUS_LABELS: Record<OutreachStatus, string> = {
  raw: 'Raw',
  enriched: 'Enriched',
  qualified: 'Qualified',
  in_sequence: 'In sequence',
  replied: 'Replied',
  booked: 'Booked',
  nurture: 'Nurture',
  dead: 'Dead',
  do_not_contact: 'Do not contact',
}

export function isHiddenOutreachStatus(status: string | null | undefined): boolean {
  return status === 'raw' || status === 'enriched'
}
