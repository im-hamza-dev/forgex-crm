import { requireRole } from '@/server/shared/require-session'
import { handleRouteError } from '@/server/shared/handle-route-error'
import { ok } from '@/lib/api/responses'
import { ENV_SERVER } from '@/constants/env.server'
import { listRecentIntake } from '@/server/intake/intake.server'
import { capiConfigured, listRecentCapiEvents } from '@/server/meta/capi'

export async function GET() {
  try {
    await requireRole(['admin'])
    const appUrl = ENV_SERVER.APP_URL
    return ok({
      intake_url: `${appUrl}/api/public/intake`,
      calcom_url: `${appUrl}/api/webhooks/calcom`,
      calcom_secret_configured: Boolean(ENV_SERVER.CALCOM_WEBHOOK_SECRET),
      turnstile_configured: Boolean(ENV_SERVER.TURNSTILE_SECRET_KEY),
      intake_origins_configured: Boolean(ENV_SERVER.INTAKE_ALLOWED_ORIGINS),
      recent_intake: await listRecentIntake(),
      capi_configured: capiConfigured(),
      capi_test_mode: Boolean(ENV_SERVER.META_CAPI_TEST_EVENT_CODE),
      recent_capi: await listRecentCapiEvents(),
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
