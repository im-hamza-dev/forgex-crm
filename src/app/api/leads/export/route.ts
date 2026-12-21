import { exportLeadsCsv } from '@/server/prospects/prospects.server'
import { handleRouteError } from '@/server/shared/handle-route-error'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const view = searchParams.get('view') === 'prospects' ? 'prospects' : 'pipeline'
    const ids = searchParams.get('ids')?.split(',').filter(Boolean)
    const csv = await exportLeadsCsv({ view, leadIds: ids })
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="leads-${view}.csv"`,
      },
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
