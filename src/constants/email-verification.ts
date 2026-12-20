export const EMAIL_RESULT_MAP: Record<string, string> = {
  valid: 'valid',
  deliverable: 'valid',
  ok: 'valid',
  catch_all: 'catch_all',
  'catch-all': 'catch_all',
  accept_all: 'catch_all',
  'accept-all': 'catch_all',
  risky: 'risky',
  role: 'risky',
  disposable: 'risky',
  invalid: 'invalid',
  undeliverable: 'invalid',
  bounce: 'invalid',
}

export function mapVerifierResult(value: string): string {
  return EMAIL_RESULT_MAP[value.trim().toLowerCase()] ?? 'unknown'
}

// Phase 7 rules:
// - Skip email steps when primary email_status is invalid.
// - Preflight counts unverified/unknown/catch_all as "email not verified".
// - Queue email cards show amber "Email not verified".
// - Members cannot Done unverified email steps; admin/manager confirm override.
// - Settings toggle "Require verified email for email steps" defaults on.
export const REQUIRE_VERIFIED_EMAIL_DEFAULT = true
