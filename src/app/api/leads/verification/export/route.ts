import { exportUnverifiedEmails } from '@/server/verification/verification.server'
import { handleRouteError } from '@/server/shared/handle-route-error'

export async function GET() {
  try {
    const csv = await exportUnverifiedEmails()
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="emails-for-verification.csv"',
      },
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
