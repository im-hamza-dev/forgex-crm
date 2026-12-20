# Forgex CRM intake API

`POST /api/public/intake`

Public, unauthenticated. CORS origins come from `INTAKE_ALLOWED_ORIGINS`.

## Request

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "company": "Analytical Engines",
  "phone": "+1 415 555 0100",
  "message": "We need a custom CRM.",
  "service_interest": "custom_crm",
  "budget_range": "10k-25k",
  "timeline": "1-3 months",
  "consent": true,
  "form_id": "contact_page",
  "utm_source": "google",
  "utm_medium": "cpc",
  "utm_campaign": "brand",
  "referrer": "https://forgex.systems",
  "landing_page": "https://forgex.systems/contact",
  "website_url_hp": "",
  "turnstile_token": ""
}
```

Honeypot field: `website_url_hp`. If it is filled, the API still returns `{ "ok": true }` and creates no lead.

`form_id` may be `contact_page` (default), `offer_doc`, or `blog_subscribe`. Optional Meta fields: `meta_event_id` (UUID), `fbp`, `fbc`. `offer_doc` also accepts `offer`: `saas_sprint` or `growth_system`.

- `contact_page`: name, email, and message required. Source `website`.
- `offer_doc`: email required. Source `offer_doc`.
- `blog_subscribe`: email required. Source `blog_subscribe`, outreach status `nurture`, no admin notification.

Old contact payloads without `form_id` still work.

## Response

Always `{ "ok": true }` for accepted or honeypot requests. The API never returns lead ids.

Rate limits: 5 submissions per IP per 10 minutes, 3 per email per day. Over limit returns 429 with `Retry-After`.

## Cal.com webhook

`POST /api/webhooks/calcom`

Send the raw body. Sign with HMAC SHA-256 using `CALCOM_WEBHOOK_SECRET`. Header: `x-cal-signature-256`.
