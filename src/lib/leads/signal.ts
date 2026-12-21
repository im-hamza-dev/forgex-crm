export type SignalFields = {
  source_signal?: string | null
  meta_ads_active?: boolean | null
  meta_ads_count?: number | null
  landing_page_type?: string | null
  has_booking_tool?: boolean | null
  google_rating?: number | null
  google_reviews_count?: number | null
  funding_stage?: string | null
  funding_date?: string | null
  accelerator?: string | null
  accelerator_batch?: string | null
}

function monthYear(value: string): string | null {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

export function buildSourceSignal(fields: SignalFields): string | null {
  if (fields.source_signal?.trim()) return fields.source_signal.trim().slice(0, 160)

  const ads = fields.meta_ads_count ?? 0
  if (fields.meta_ads_active && ads > 0) {
    if (fields.landing_page_type === 'linktree') {
      return `Running ${ads} Meta ads to a Linktree`.slice(0, 160)
    }
    if (fields.landing_page_type === 'website' && fields.has_booking_tool === false) {
      return `Running ${ads} Meta ads to a site with no booking`.slice(0, 160)
    }
    return `Running ${ads} Meta ads`.slice(0, 160)
  }

  if (fields.google_rating != null && fields.google_reviews_count != null) {
    const booking =
      fields.has_booking_tool === false ? ', no online booking' : ''
    return `${fields.google_rating} stars from ${fields.google_reviews_count} Google reviews${booking}`.slice(0, 160)
  }

  if (fields.funding_stage && fields.funding_date) {
    const when = monthYear(fields.funding_date)
    if (when) return `Raised a ${fields.funding_stage.replace('_', '-')} round in ${when}`.slice(0, 160)
  }
  if (fields.accelerator) {
    const batch = fields.accelerator_batch ? ` ${fields.accelerator_batch}` : ''
    return `In ${fields.accelerator}${batch}`.slice(0, 160)
  }
  return null
}
