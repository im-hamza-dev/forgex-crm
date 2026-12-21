import { createServiceClient } from '@/lib/supabase/service'
import { requireRole } from '@/server/shared/require-session'
import { normalizeEmail } from '@/lib/leads/normalize'
import { mapVerifierResult } from '@/constants/email-verification'
import { addSuppression } from '@/server/suppression/check'
import { rescoreLead } from '@/server/scoring/scoring.server'

export async function exportUnverifiedEmails(): Promise<string> {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  const { data: leads } = await service
    .from('leads')
    .select('email_normalized, email_status')
    .in('email_status', ['unverified', 'unknown'])
  const { data: contacts } = await service
    .from('lead_contacts' as never)
    .select('email_normalized, email_status')
  const emails = new Set<string>()
  for (const row of leads ?? []) {
    if (row.email_normalized) emails.add(row.email_normalized)
  }
  for (const row of (contacts ?? []) as { email_normalized: string | null; email_status?: string }[]) {
    if (
      row.email_normalized &&
      (!row.email_status || row.email_status === 'unverified' || row.email_status === 'unknown')
    ) {
      emails.add(row.email_normalized)
    }
  }
  return ['email', ...emails].join('\n')
}

export async function importVerificationResults(input: {
  rows: { email: string; result: string }[]
  verifier: string
}) {
  await requireRole(['admin', 'manager'])
  const service = createServiceClient()
  const summary = {
    updated: 0,
    notFound: 0,
    byStatus: {} as Record<string, number>,
  }

  for (const row of input.rows) {
    const email = normalizeEmail(row.email)
    if (!email) {
      summary.notFound += 1
      continue
    }
    const status = mapVerifierResult(row.result)
    summary.byStatus[status] = (summary.byStatus[status] ?? 0) + 1

    const { data: leads } = await service
      .from('leads')
      .select('id')
      .eq('email_normalized', email)
    const { data: contacts } = await service
      .from('lead_contacts' as never)
      .select('id, lead_id')
      .eq('email_normalized', email)

    const leadIds = new Set<string>()
    for (const lead of leads ?? []) leadIds.add(lead.id)
    for (const contact of (contacts ?? []) as { id: string; lead_id: string }[]) {
      leadIds.add(contact.lead_id)
      await service
        .from('lead_contacts' as never)
        .update({
          email_status: status,
          email_verified_at: new Date().toISOString(),
        } as never)
        .eq('id', contact.id)
    }

    if (leadIds.size === 0) {
      summary.notFound += 1
      continue
    }

    for (const leadId of leadIds) {
      await service
        .from('leads')
        .update({
          email_status: status,
          email_verified_at: new Date().toISOString(),
          email_verifier: input.verifier,
        } as never)
        .eq('id', leadId)
      if (status === 'invalid') {
        await addSuppression({
          type: 'email',
          value: email,
          channel: 'email',
          reason: 'manual',
          source: 'verification',
          leadId,
        })
      }
      await rescoreLead(leadId)
      summary.updated += 1
    }
  }

  return summary
}
