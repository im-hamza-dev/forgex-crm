// Server-only — never import in client components or app/
export const ENV_SERVER = {
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY!,
  RESEND_API_KEY: process.env.RESEND_API_KEY!,
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER ?? 'resend',
  EMAIL_FROM: process.env.EMAIL_FROM ?? 'noreply@forgex.systems',
  SUPPORT_EMAIL: process.env.SUPPORT_EMAIL ?? 'hamza@forgex.systems',
  BREVO_SMTP_HOST: process.env.BREVO_SMTP_HOST,
  BREVO_SMTP_PORT: process.env.BREVO_SMTP_PORT,
  BREVO_SMTP_USER: process.env.BREVO_SMTP_USER,
  BREVO_SMTP_PASS: process.env.BREVO_SMTP_PASS,
  INTAKE_ALLOWED_ORIGINS: process.env.INTAKE_ALLOWED_ORIGINS ?? '',
  RATE_LIMIT_SALT: process.env.RATE_LIMIT_SALT ?? 'forgex-intake',
  CALCOM_WEBHOOK_SECRET: process.env.CALCOM_WEBHOOK_SECRET ?? '',
  TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY ?? '',
  DEFAULT_PHONE_COUNTRY: process.env.DEFAULT_PHONE_COUNTRY ?? 'US',
  APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? '',
} as const
