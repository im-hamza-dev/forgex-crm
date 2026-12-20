import { z } from 'zod'
import { ENV_SERVER } from '@/constants/env.server'
import { processIntake } from '@/server/intake/intake.server'

const schema = z.object({
  name: z.string().trim().max(200).optional(),
  email: z.string().trim().email().max(320),
  company: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(50).optional(),
  message: z.string().trim().max(4000).optional(),
  service_interest: z.string().trim().max(100).optional(),
  budget_range: z.string().trim().max(100).optional(),
  timeline: z.string().trim().max(100).optional(),
  consent: z.boolean().optional(),
  form_id: z.enum(['contact_page', 'offer_doc', 'blog_subscribe']).optional(),
  offer: z.enum(['saas_sprint', 'growth_system']).optional(),
  meta_event_id: z.string().uuid().optional(),
  fbp: z.string().trim().max(200).optional(),
  fbc: z.string().trim().max(200).optional(),
  utm_source: z.string().trim().max(200).optional(),
  utm_medium: z.string().trim().max(200).optional(),
  utm_campaign: z.string().trim().max(200).optional(),
  utm_term: z.string().trim().max(200).optional(),
  utm_content: z.string().trim().max(200).optional(),
  referrer: z.string().trim().max(500).optional(),
  landing_page: z.string().trim().max(500).optional(),
  website_url_hp: z.string().optional(),
  turnstile_token: z.string().optional(),
})

function allowedOrigin(origin: string | null): string | null {
  const allowed = ENV_SERVER.INTAKE_ALLOWED_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!origin) return allowed[0] ?? null
  if (allowed.length === 0) return origin
  return allowed.includes(origin) ? origin : null
}

function corsHeaders(origin: string | null): HeadersInit {
  const allow = allowedOrigin(origin)
  return {
    'Access-Control-Allow-Origin': allow ?? 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}

export async function OPTIONS(request: Request) {
  const origin = request.headers.get('origin')
  if (!allowedOrigin(origin) && ENV_SERVER.INTAKE_ALLOWED_ORIGINS) {
    return new Response(null, { status: 403 })
  }
  return new Response(null, { status: 204, headers: corsHeaders(origin) })
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (ENV_SERVER.INTAKE_ALLOWED_ORIGINS && !allowedOrigin(origin)) {
    return Response.json({ ok: false }, { status: 403, headers: corsHeaders(origin) })
  }

  const json: unknown = await request.json().catch(() => null)
  const parsed = schema.safeParse(json)
  if (!parsed.success) {
    return Response.json({ ok: true }, { status: 200, headers: corsHeaders(origin) })
  }

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    'unknown'

  const result = await processIntake({
    payload: parsed.data,
    ip,
    userAgent: request.headers.get('user-agent'),
  })

  if (result.status === 429) {
    return Response.json(
      { ok: false },
      {
        status: 429,
        headers: {
          ...corsHeaders(origin),
          'Retry-After': String(result.retryAfter ?? 600),
        },
      },
    )
  }

  return Response.json({ ok: true }, { status: 200, headers: corsHeaders(origin) })
}
