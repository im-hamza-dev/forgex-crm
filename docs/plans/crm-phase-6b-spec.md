# FORGEX CRM: PHASE 6B ADD-ON SPEC FOR CURSOR
## Lead signals, import presets, email verification, AI first lines, intake extensions, Meta Conversions API

This spec **extends** the Forgex CRM Lead Engine Master Spec. All global rules in its section 0 (stack, mandatory patterns, roles, database rules, env handling, Report Back format) apply unchanged. Save this file as `docs/plans/crm-phase-6b-spec.md` before writing code.

**Where it sits:** run after Phase 6 (import, scoring, suppression) and **before Phase 7**. Sections 6B.5 and 6B.6 also need Phase 5 live. Section 6B.4 adds rules that Phase 7 must respect; if Phase 7 is already built, apply them there.

Work in sub phases: **6B.1, 6B.2, 6B.3, 6B.4, 6B.5, 6B.6**. Do ONE at a time, then stop and give the Report Back.

---

## 6B.1 SCHEMA: SEGMENTS, SIGNALS, VERIFICATION

Discover first (section 0.4 of the master spec): current `leads` columns after Phase 4 and 6, the source enum, scoring constants, import wizard field list.

### Enums (own migration file, run first, idempotent wrappers)
```sql
CREATE TYPE lead_segment AS ENUM ('saas','fitness','service','other');
CREATE TYPE landing_page_type AS ENUM ('website','linktree','booking_tool','instagram','facebook','whatsapp','lead_form','none','unknown');
CREATE TYPE funding_stage AS ENUM ('pre_seed','seed','accelerator','series_a','other','unknown');
CREATE TYPE email_status AS ENUM ('unverified','valid','risky','catch_all','invalid','unknown');
```
Source enum: add only missing values with `ADD VALUE IF NOT EXISTS`: `google_maps`, `meta_ad_library`, `apollo`, `accelerator`, `funding_news`, `product_hunt`, `wellfound`, `offer_doc`, `blog_subscribe`. If source is plain text, skip and report. Update every source label map and dropdown.

### New `leads` columns (`ADD COLUMN IF NOT EXISTS`, all nullable unless stated)
| Group | Columns |
|---|---|
| Segment | `segment lead_segment not null default 'other'`, `sub_niche text` |
| Meta ads signal | `meta_ads_active boolean`, `meta_ads_count int`, `meta_ads_last_seen date`, `meta_page_id text`, `meta_page_url text`, `ad_library_url text`, `ad_copy_sample text` (max 500) |
| Landing page | `landing_page_url text`, `landing_page_type landing_page_type`, `has_booking_tool boolean` |
| Google Maps | `google_place_id text`, `google_rating numeric(2,1)`, `google_reviews_count int`, `city text`, `address text` |
| Funding (SaaS) | `funding_stage funding_stage`, `funding_amount_usd bigint`, `funding_date date`, `accelerator text`, `accelerator_batch text`, `investors text` |
| Social | `facebook_url text` (Instagram handle and LinkedIn exist from Phase 4) |
| Email verification | `email_status email_status not null default 'unverified'`, `email_verified_at timestamptz`, `email_verifier text` |
| Human signal | `source_signal text` (max 160, one line shown everywhere, e.g. "Running 6 Meta ads to a Linktree", "Raised a seed round in October") |
| Raw | `signal_payload jsonb` (original import row fields not mapped elsewhere) |

Indexes: `(segment, outreach_status)`, `(email_status)`, `(meta_page_id)`, `(google_place_id)`, `(funding_date desc)`. Unique partial index on `google_place_id` and on `meta_page_id` only if the duplicate diagnostic query returns zero rows; otherwise plain index and report counts.

`lead_contacts`: add `email_status email_status not null default 'unverified'`, `email_verified_at timestamptz`.

Backfill: `segment` stays `other` for existing rows; report counts. Existing leads with a manual email keep `unverified`.

Regenerate types after migration.

---

## 6B.2 IMPORT: PRESETS, SIGNAL MAPPING, AD LIBRARY GROUPING

### Mappable fields
Add every 6B.1 column to the import wizard's field list (Phase 6.4 step 2), plus `segment` and `sub_niche` as batch level defaults (chosen once per import, overridable per column).

### Import presets (`src/constants/import-presets.ts`)
A preset = saved column mapping + default source + default segment + optional transform. Selecting a preset in step 2 prefills the mapping; the user can still edit it. Presets:
1. **Apify Google Maps** (`compass/crawler-google-places`): source `google_maps`.
2. **Apify Meta Ad Library**: source `meta_ad_library`, transform `group_by_page` (below).
3. **Apollo export**: source `apollo`.
4. **Funded SaaS sheet** (my own sheet): source `funding_news` or `accelerator` by column, segment `saas`.

**Do not guess column names.** Ask me for one sample CSV per preset (I will export them from Apify and Apollo), build the mapping from the real headers, and list them in the Report Back. Store presets in code; admins can additionally save a custom mapping as a named preset in a small `import_presets` table (admin and manager, RLS staff only).

### Transform `group_by_page` (Meta Ad Library)
Ad Library exports are one row per ad. Before dedupe, group rows by page id (fall back to page name + landing domain):
- `meta_ads_count` = active ads in the group; `meta_ads_active = true`; `meta_ads_last_seen` = latest start date.
- `landing_page_url` = most frequent landing URL; `ad_copy_sample` = first 500 chars of the most recent ad body; `ad_library_url` and `meta_page_url` from the row.
- `company` = page name; `domain` from landing URL when it is not a link in bio or social host.
Preview (step 3) shows the grouped count ("312 ads grouped into 58 businesses").

### Landing page classifier `src/lib/leads/landing.ts` (pure, no network)
`classifyLandingPage(url) -> { type: landing_page_type, hasBookingTool: boolean }` by host and path, with lists in constants:
- linktree: `linktr.ee`, `beacons.ai`, `stan.store`, `linkin.bio`, `bio.link`, `taplink`
- booking_tool: `calendly.com`, `acuityscheduling.com`, `cal.com`, `mindbodyonline.com`, `glofox`, `vagaro.com`, `setmore.com`, `square.site` booking paths, `fresha.com`, `janeapp.com`, `trainerize`, `tidycal.com`
- instagram / facebook / whatsapp: `instagram.com`, `facebook.com` or `fb.me`, `wa.me` or `api.whatsapp.com`
- lead_form: `fb.com/forms`, Meta instant form markers if present in the export
- empty URL: `none`; anything else: `website`
Run at import and on edit of `landing_page_url`. Unit tests for every list entry if a test runner exists.

### `source_signal` builder `src/lib/leads/signal.ts` (pure)
Generate the one line from fields when the import does not provide one. Examples:
- ads + linktree: "Running {n} Meta ads to a Linktree"
- ads + website without booking tool: "Running {n} Meta ads to a site with no booking"
- maps: "{rating} stars from {count} Google reviews, no online booking"
- funding: "Raised a {stage} round in {Month YYYY}" or "In {accelerator} {batch}"
Never invent: if a field is missing, drop that part. Admin and manager can edit the line by hand (activity logged).

Tests: import the 4 sample CSVs; grouping counts match; classifier output spot checked on 20 rows; re-import gives 0 new.

---

## 6B.3 SCORING ADDITIONS

Extend `src/constants/scoring.ts` and `scoreLead()` (Phase 6.3). Keep all weights in constants. Rules apply **per segment**; existing generic rules stay.

| Rule | Segment | Points |
|---|---|---|
| `meta_ads_active` | fitness, service | +20 |
| `meta_ads_count >= 5` | fitness, service | +5 |
| landing type `linktree`, `instagram`, `facebook`, `whatsapp` or `none` | fitness, service | +15 |
| `has_booking_tool = false` with a website | fitness, service | +10 |
| `google_reviews_count >= 30` | fitness, service | +10 |
| `google_rating >= 4.0` | fitness, service | +5 |
| funded within 90 days | saas | +25 |
| funded 91 to 180 days ago | saas | +10 |
| accelerator batch within 6 months | saas | +15 |
| `funding_stage` in pre_seed, seed, accelerator | saas | +10 |
| `email_status = valid` | all | +10 |
| `email_status = catch_all` or `risky` | all | -5 |
| `email_status = invalid` | all | -40 |

- Remove double counting: the Phase 6 "valid business email +10" rule is replaced by the `email_status` rules once a lead has any status other than `unverified`; while `unverified`, keep the Phase 6 rule.
- Breakdown tooltip lists each rule hit. Re-score triggers add: edits to any 6B.1 signal field, verification results import.
- Admin "Re-score all" (Phase 6) covers new rules.

Tests: a fitness studio with 6 ads to a Linktree, 40 reviews and a valid email scores at least 70 (hot); a seed startup funded 30 days ago with a valid founder email scores at least 70; an invalid email drops a lead below the qualify threshold.

---

## 6B.4 EMAIL VERIFICATION FLOW

Verification is done **outside** the CRM with a pay as you go verifier. The CRM imports the results and enforces them.

### Verification export
Prospects view bulk action **"Export for verification"** (admin, manager): CSV of `email` only (deduped, normalized), for leads and contacts with `email_status in ('unverified','unknown')`. Marks nothing.

### Verification results import `/leads/verification` (admin, manager)
- Upload the verifier's CSV. Map two columns: email, result. Result mapping table in constants (case insensitive):
  `valid`, `deliverable`, `ok` -> `valid`; `catch_all`, `catch-all`, `accept_all`, `accept-all` -> `catch_all`; `risky`, `role`, `disposable` -> `risky`; `invalid`, `undeliverable`, `bounce` -> `invalid`; anything else -> `unknown`.
- Updates `leads` and `lead_contacts` by `email_normalized`. Sets `email_verified_at = now()`, `email_verifier` = name entered in the form. Logs activity per lead (batched), re-scores, shows a summary (updated, not found, by status).
- `invalid` also adds an email channel suppression with reason `manual` and source `verification` (not `bounced`), so reports keep real bounces separate from verifier results.

### Rules Phase 7 must respect
- Enrolling into a campaign whose steps include `email`: leads whose primary email is `invalid` skip the email steps (non email steps continue); `unverified`, `unknown` and `catch_all` show in the pre flight counts as "email not verified".
- Today queue email cards for non `valid` emails: amber banner "Email not verified"; **members cannot mark Done**, admin and manager can with a confirm.
- Settings, Outreach tab: toggle "Require verified email for email steps" (default on).

Tests: export, verify 20 emails externally, import results, statuses and scores update, queue behavior matches per role.

---

## 6B.5 PUBLIC INTAKE EXTENSIONS (for website W8)

Extend `POST /api/public/intake` (Phase 5.3). Backwards compatible: existing payloads keep working.

### New optional fields (zod)
| Field | Rule |
|---|---|
| `form_id` | now one of `contact_page`, `offer_doc`, `blog_subscribe` |
| `offer` | `saas_sprint` or `growth_system`, only meaningful for `offer_doc` |
| `meta_event_id` | UUID string |
| `fbp`, `fbc` | strings, max 200 |

### Validation by form
- `contact_page`: unchanged (name, email, message required).
- `offer_doc`: email required, name optional, message optional.
- `blog_subscribe`: email required, everything else optional.

### Lead handling by form
- `offer_doc` new lead: `source = 'offer_doc'`, `segment` = `saas` for `saas_sprint`, `service` for `growth_system`, `outreach_status = 'qualified'`, note "Requested the {offer} offer doc". Matched lead: note plus activity, no status change unless it is `raw` or `enriched` (then `qualified`).
- `blog_subscribe` new lead: `source = 'blog_subscribe'`, `outreach_status = 'nurture'`, no admin notification (daily count only in the dashboard later). Matched lead: activity only.
- `contact_page`: unchanged from Phase 5, plus `segment = 'saas'` when `service_interest` is one of the SaaS options. Map other values through a constant `SERVICE_INTEREST_SEGMENT` so a Growth System option can be added later without code changes.
- All forms: keep `meta_event_id`, `fbp`, `fbc`, client IP and user agent **only in `intake_submissions.payload`** (not on the lead), for 6B.6. IP is stored raw only for the CAPI call, then replaced by the hash once the CAPI job finishes or after 7 days, whichever first.

Update `docs/intake-api.md` with the new contract.

Tests: one curl per form_id with valid, minimal and invalid payloads; old v2 contact payload still returns 200.

---

## 6B.6 META CONVERSIONS API (server side events)

### Env
`META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, `META_CAPI_TEST_EVENT_CODE` (optional), `META_GRAPH_API_VERSION`. If the ID or token is missing, the module does nothing and Settings shows "Not configured".

### Module `src/server/meta/capi.ts`
- **Verify the current Conversions API docs before coding** (endpoint, required fields, hashing and normalization rules, Graph API version) and quote the doc sections used in the Report Back.
- `sendCapiEvent({ eventName, eventId, eventTime, eventSourceUrl, userData, customData })`, POST to the documented events endpoint with `action_source = 'website'`.
- `userData`: SHA-256 hashed and normalized per docs: `em` (email), `ph` (phone E.164 digits), `fn`, `ln`, `country` when known; unhashed `client_ip_address`, `client_user_agent`, `fbp`, `fbc` when present.
- **Send only for leads that came through a website form** (`contact_page`, `offer_doc`) or a Cal.com booking. Never send for imported, outreach, manual or `blog_subscribe` leads.
- Never block the intake or webhook response: run after the response (`after()` from `next/server` if available in our Next version, else a fire and forget promise with error capture). 5 second timeout, 2 retries with backoff, then mark failed.

### Events
| Trigger | Event | `event_id` |
|---|---|---|
| Intake `contact_page` creates or matches a lead | `Lead` | `meta_event_id` from the payload (dedupes with the browser Pixel event). If missing, a new UUID |
| Intake `offer_doc` | `Lead` with `content_name = 'offer_doc'` | `meta_event_id` |
| Cal.com `BOOKING_CREATED` (lead from a website form or created by the booking) | `Schedule` | `booking_<calcom_uid>` |
| Lead stage moves to won | none in this phase (offline conversions later) | |

### Logging `capi_events` table
`id, lead_id, intake_submission_id, booking_id, event_name, event_id, status ('sent','failed','skipped'), http_status, response jsonb (trimmed), created_at`. RLS: admin select only.

### Settings, Integrations card (Phase 5.5)
Show: CAPI configured yes or no (never the token), test mode on or off, last 20 CAPI events with status. Button "Send test event" (admin) that sends a `Lead` with the test event code to a fake hashed address.

Tests: with test event code set, submit the website contact form: Meta Events Manager shows browser and server `Lead` with the same event ID, marked deduplicated. Import a lead or subscribe to the blog: no server event, `capi_events` row `skipped`. Book a call: server `Schedule` arrives. Token missing: intake still returns 200, nothing sent.

---

## 6B.7 AI FIRST LINES (personalised opening line per lead)

Same copy and paste pattern as the Docs AI panel. No LLM API calls from the server.

- New columns on `enrollments` (Phase 7) or, if Phase 7 is not built yet, on `leads`: `custom_line text` (max 220), `custom_line_status text check (custom_line_status in ('empty','draft','approved')) default 'empty'`, `custom_line_updated_by uuid`, `custom_line_updated_at`.
- Prospects view and Campaign enrollments table: bulk action **"First lines: copy AI prompt"** for up to 25 selected rows. Builds one prompt from `src/constants/first-line-prompt.ts` containing, per lead: id, first name, company, segment, sub_niche, `source_signal`, `ad_copy_sample` (trimmed), landing page type, Google rating and reviews, funding stage, date and accelerator. **No email, phone or notes.** The prompt asks for JSON only: `{ "<lead_id>": "<one sentence, max 25 words, specific to the facts given, no flattery, no dashes>" }`.
- **"Paste AI lines"** modal: paste JSON, validate (known ids only, length, strips quotes and dashes), preview table with edit per row, save as `draft`. Approve per row or "Approve all shown" (admin, manager; member can approve only for own assigned leads).
- Template variable `{{custom_line}}` (Phase 7.3). A queue item whose template uses `{{custom_line}}` and whose line is not `approved` is blocked like a missing variable.
- Also add template variables: `{{signal}}` (= `source_signal`), `{{round}}` (funding stage label, e.g. "seed round"), `{{ad_count}}`, `{{city}}`, `{{sub_niche}}`.

Tests: generate for 10 leads, paste back valid and broken JSON, approve, render in a queue card, member restrictions.

---

## REPORT BACK (as in the master spec, plus)
- 6B.2: the real CSV headers per preset and the final mapping.
- 6B.6: the Conversions API doc references used and a Test Events screenshot description.

## OUT OF SCOPE
Calling Apify, Apollo, Clay or a verifier API from the CRM; LLM API calls; Gmail sending (still Sequencer v2); offline conversion uploads for won deals; website code.

When I say **"Start Phase 6B.1"** (and so on), run schema discovery, post findings and a short file plan, then implement that sub phase only and stop.
