export const IMPORT_FIELDS = [
  { value: 'company', label: 'Company' },
  { value: 'contact_name', label: 'Contact name' },
  { value: 'first_name', label: 'First name' },
  { value: 'last_name', label: 'Last name' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'website', label: 'Website' },
  { value: 'linkedin_url', label: 'LinkedIn' },
  { value: 'instagram_handle', label: 'Instagram' },
  { value: 'job_title', label: 'Job title' },
  { value: 'country', label: 'Country' },
  { value: 'industry', label: 'Industry' },
  { value: 'company_size', label: 'Company size' },
  { value: 'notes', label: 'Notes' },
  { value: 'tags', label: 'Tags' },
  { value: 'source', label: 'Source' },
] as const

export type ImportField = (typeof IMPORT_FIELDS)[number]['value']

const HEADER_GUESSES: Record<string, ImportField> = {
  company: 'company',
  company_name: 'company',
  organization: 'company',
  name: 'contact_name',
  contact: 'contact_name',
  contact_name: 'contact_name',
  full_name: 'contact_name',
  first_name: 'first_name',
  firstname: 'first_name',
  last_name: 'last_name',
  lastname: 'last_name',
  email: 'email',
  email_address: 'email',
  phone: 'phone',
  phone_number: 'phone',
  mobile: 'phone',
  website: 'website',
  domain: 'website',
  url: 'website',
  linkedin: 'linkedin_url',
  linkedin_url: 'linkedin_url',
  instagram: 'instagram_handle',
  title: 'job_title',
  job_title: 'job_title',
  country: 'country',
  industry: 'industry',
  size: 'company_size',
  company_size: 'company_size',
  employees: 'company_size',
  notes: 'notes',
  tags: 'tags',
  source: 'source',
}

export function guessImportField(header: string): ImportField | '' {
  const key = header.trim().toLowerCase().replace(/[\s-]+/g, '_')
  return HEADER_GUESSES[key] ?? ''
}
