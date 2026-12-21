export type FirstLineLead = {
  id: string
  first_name: string
  company: string | null
  segment: string | null
  sub_niche: string | null
  source_signal: string | null
  ad_copy_sample: string | null
  landing_page_type: string | null
  google_rating: number | null
  google_reviews_count: number | null
  funding_stage: string | null
  funding_date: string | null
  accelerator: string | null
}

export function buildFirstLinePrompt(leads: FirstLineLead[]): string {
  const facts = leads
    .map((lead) =>
      [
        `id: ${lead.id}`,
        `first_name: ${lead.first_name || 'unknown'}`,
        `company: ${lead.company ?? ''}`,
        `segment: ${lead.segment ?? ''}`,
        `sub_niche: ${lead.sub_niche ?? ''}`,
        `source_signal: ${lead.source_signal ?? ''}`,
        `ad_copy_sample: ${(lead.ad_copy_sample ?? '').slice(0, 180)}`,
        `landing_page_type: ${lead.landing_page_type ?? ''}`,
        `google_rating: ${lead.google_rating ?? ''}`,
        `google_reviews_count: ${lead.google_reviews_count ?? ''}`,
        `funding_stage: ${lead.funding_stage ?? ''}`,
        `funding_date: ${lead.funding_date ?? ''}`,
        `accelerator: ${lead.accelerator ?? ''}`,
      ].join('\n'),
    )
    .join('\n\n')

  return `Write one personalised opening line per lead. Use only the facts given. No flattery. No dashes. Max 25 words. Return JSON only in this shape: { "<lead_id>": "<one sentence>" }.

${facts}`
}
