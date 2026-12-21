export type ImportPreset = {
  id: string
  name: string
  defaultSource: string
  defaultSegment: string
  transform?: 'group_by_page'
  mapping: Record<string, string>
}

// Header maps stay empty until sample CSVs are provided. Selecting a preset
// still sets source, segment, and transform; the user maps columns by hand.
export const IMPORT_PRESETS: ImportPreset[] = [
  {
    id: 'apify_google_maps',
    name: 'Apify Google Maps',
    defaultSource: 'google_maps',
    defaultSegment: 'service',
    mapping: {},
  },
  {
    id: 'apify_meta_ad_library',
    name: 'Apify Meta Ad Library',
    defaultSource: 'meta_ad_library',
    defaultSegment: 'service',
    transform: 'group_by_page',
    mapping: {},
  },
  {
    id: 'apollo',
    name: 'Apollo export',
    defaultSource: 'apollo',
    defaultSegment: 'saas',
    mapping: {},
  },
  {
    id: 'funded_saas',
    name: 'Funded SaaS sheet',
    defaultSource: 'funding_news',
    defaultSegment: 'saas',
    mapping: {},
  },
]
