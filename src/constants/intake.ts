export const INTAKE_FORM_IDS = ['contact_page', 'offer_doc', 'blog_subscribe'] as const
export type IntakeFormId = (typeof INTAKE_FORM_IDS)[number]

export const SERVICE_INTEREST_SEGMENT: Record<string, 'saas' | 'fitness' | 'service' | 'other'> = {
  saas_mvp: 'saas',
  workflow_automation: 'saas',
  custom_crm: 'saas',
  ai_agents: 'saas',
  tech_retainer: 'saas',
  other: 'other',
}

export const OFFER_SEGMENT: Record<string, 'saas' | 'service'> = {
  saas_sprint: 'saas',
  growth_system: 'service',
}
