# Forgex CRM Lead Engine — phased build plan

**Canonical plan file:** `lead_engine_build_de7cee2c.plan.md`. Ignore any other Lead Engine plan copies.

## Inputs covered

- Master spec: Lead Engine phases 0–8
- Add-on spec: Phase 6B signals, import presets, email verification, AI first lines, intake extensions, Meta CAPI
- Planning answers: Phase 0 stays Markdown; manual-create sources keep the current channel list
- Discussion: prospects and leads share one `leads` table; signals are per-lead columns added in 6B, not a separate table
- After each implemented phase or 6B sub-phase, commit that phase's code. Do not push unless asked.

## Docs to add (first implementation step)

There is no `plans/` folder today. After this plan is approved, add:

- [docs/plans/Forgex_CRM_Lead_Engine_Cursor_Spec.md](docs/plans/Forgex_CRM_Lead_Engine_Cursor_Spec.md) — master spec, unchanged
- [docs/plans/crm-phase-6b-spec.md](docs/plans/crm-phase-6b-spec.md) — Phase 6B add-on spec, unchanged (filename required by that spec)
- [docs/plans/LEAD_ENGINE_BUILD_PLAN.md](docs/plans/LEAD_ENGINE_BUILD_PLAN.md) — this phased plan, including the repo-vs-spec decisions below

Work rule: implement **one phase or 6B sub-phase at a time**. After each, commit that phase, stop, and Report Back. Do not start the next until asked (`Start Phase N` or `Start Phase 6B.N`). Do not push unless asked.

## Sequence

```mermaid
flowchart LR
  P0[Phase0] --> P1[Phase1]
  P1 --> P2[Phase2]
  P2 --> P3[Phase3]
  P3 --> P4[Phase4]
  P4 --> P5[Phase5]
  P5 --> P6[Phase6]
  P6 --> B1[6B1]
  B1 --> B2[6B2]
  B2 --> B3[6B3]
  B3 --> B4[6B4]
  B4 --> B5[6B5]
  B5 --> B6[6B6]
  B6 --> B7[6B7]
  B7 --> P7[Phase7]
  P7 --> P8[Phase8]
```

6B sits **after Phase 6 and before Phase 7**. 6B.5 and 6B.6 also need Phase 5 live. 6B.4 and 6B.7 add rules Phase 7 must respect.

## Decisions that override the specs

These come from the live repo plus earlier planning answers, updated for 6B:

- **Phase 0 stays on Markdown.** Docs currently uses [src/components/docs/RichDocEditor.tsx](src/components/docs/RichDocEditor.tsx) (textarea) and `AiCopyWidget` in [src/components/docs/DocEditor.tsx](src/components/docs/DocEditor.tsx). Do not restore TipTap JSON as the editor format. Adapt insert/sanitize/prompt to Markdown, and still handle leftover `__LEGACY_TIPTAP__` docs. 6B.7 first lines reuse this copy-paste pattern, not an LLM API.
- **Lead sources keep the current channel list** in [src/constants/lead-sources.ts](src/constants/lead-sources.ts) for manual create. Do not reintroduce `website_form` in the UI. Website contact intake uses existing `website`.
- **Phase 4 adds only missing engine values:** `cal_booking`, `csv_import`, `cold_email`. `linkedin`, `instagram`, and `referral` already exist.
- **Phase 6B.1 adds only missing 6B source values:** `google_maps`, `meta_ad_library`, `apollo`, `accelerator`, `funding_news`, `product_hunt`, `wellfound`, `offer_doc`, `blog_subscribe`. Update label maps and filters. Manual create can keep the channel dropdown; imported/intake leads still store the 6B source.
- **Prospects and leads stay in one `leads` table.** No separate prospects table. Signals are columns on `leads` (`source_signal`, ads/maps/funding fields, `signal_payload`), not a `lead_signals` table.
- **Reuse existing modules** instead of duplicating spec paths: env stays in [src/constants/env.server.ts](src/constants/env.server.ts); notifications stay in [src/server/notifications/notifications.server.ts](src/server/notifications/notifications.server.ts); team stays in [src/server/team/team.server.ts](src/server/team/team.server.ts).
- **New SQL** goes in `supabase/migrations/11_lead_engine/` using timestamp names. Never edit past migrations. User runs SQL manually.
- **No test runner** exists. Skip unit-test files; put sample inputs in the Report Back.
- **Client portal is out of scope as a feature**, but Phase 1 must not break portal PDF viewing. After `client-documents` becomes private, portal reads must use signed URLs.
- **Team emails:** master spec says team notifications are in-app only. Phase 2 stops team emails and keeps client emails.
- **No cron.** Master spec forbids workers. 6B.5 raw IP cleanup cannot be a scheduled job: hash/replace raw IP when the CAPI send finishes, and scrub leftover raw IPs older than 7 days on the next intake write or Settings Integrations load.
- **6B.2 presets cannot be guessed.** Before implementing 6B.2, ask for one sample CSV each: Apify Google Maps, Apify Meta Ad Library, Apollo export, Funded SaaS sheet. Build mappings from real headers.
- **6B.6 CAPI:** Next 16.3 has `after()` from `next/server`; use it so intake/webhook responses are not blocked. Verify current Meta docs at implementation time.
- **6B.7 before Phase 7:** put `custom_line*` columns on `leads`. Phase 7 templates and queue read those lead columns. Campaign enrollments table UI for first lines lands in Phase 7 if the table does not exist yet; Prospects bulk actions land in 6B.7.

## Current baseline (do not rebuild)

```mermaid
flowchart LR
  subgraph existing [Already in CRM]
    Leads[Leads kanban list drawer]
    Team[Team invite deactivate]
    Notes[In-app notifications bell]
    Docs[Markdown docs editor]
    Dash[Dashboard and reports]
  end
  subgraph engine [Lead Engine adds]
    Storage[Private signed files]
    Intake[Public intake and Cal.com]
    Import[CSV import scoring prospects]
    Signals[Signals verification CAPI]
    Outreach[Manual sequencer Today queue]
  end
  existing --> engine
```

Live facts that later phases must respect:

- Stages: `new_lead`, `contacted`, `qualified`, `proposal_sent`, `negotiation`, `won`, `lost`. First stage is `new_lead`. Booking maps to `contacted` only if that is the meeting stage; otherwise leave stage and report.
- `leads.contact_name` and `created_by` are NOT NULL today. `getLeads` loads the full table with no pagination.
- No `lead_contacts`, no `is_admin()` / `can_access_lead()` helpers. Role checks are inline in RLS.
- `profiles.is_active` already exists and proxy already signs out inactive users (`account_inactive`).
- Notifications table has no `link` column. UI navigates via `reference_type` + `reference_id`.
- Attachments store public URLs from `getPublicUrl` in lead, project, and client-doc upload paths.
- `/team` is already admin-gated in proxy. Invite, role change, deactivate/reactivate already exist, but deactivate does **not** reassign leads/tasks.
- Member project access is currently false in proxy (`canViewProjects: false`). Phase 1 project-file policy should match that.
- `service_type` today: `saas_mvp`, `workflow_automation`, `custom_crm`, `ai_agents`, `tech_retainer`, `other`. 6B.5 maps SaaS options through `SERVICE_INTEREST_SEGMENT`; there is no Growth System option yet.

## Phase 0 — Docs Markdown insert (small)

**Goal:** finish pending Docs AI insert without changing the Markdown editor.

Work:

- Wire `DocEditor` and `ClientDocEditor` to `editorRef.current.insertMarkdown` / `insertContent`. Keep `useImperativeHandle` deps stable.
- Add `src/lib/docs/sanitize.ts`: accept Markdown string or legacy TipTap JSON; never throw a raw `RangeError`; return a friendly toast on failure.
- If input is legacy TipTap JSON, convert to Markdown or reject with the friendly toast. Do not switch stored docs back to TipTap JSON.
- Move the full AI prompt to `src/constants/docs-ai-prompt.ts`. Keep Markdown output rules. Add `AiPromptPanel` only as the insert UI around the existing copy-prompt flow.
- Skip automated tests; list sample pastes in the Report Back.

**Stop after Phase 0.**

## Phase 1 — Storage privacy

**Goal:** private lead/project/client files, signed URLs, keep `blog-covers` public.

Discovery first: list current storage policy names, confirm buckets, confirm `client_documents.file_url` and send snapshot URL columns.

Migrations:

- `..._p1_storage_paths.sql`: add nullable `storage_path` to `lead_attachments`, `project_files`, `client_documents`, and snapshot columns if they store files. Backfill from public URLs. Keep `file_url`.
- `..._p1_storage_helpers.sql`: `is_admin()`, `is_staff()`, `can_access_lead()`, `can_access_project()`, safe UUID cast.
- `..._p1_storage_policies.sql`: set the three buckets private; replace permissive policies; tighten `blog-covers` writes to admin/manager.

App:

- `src/lib/storage/paths.ts`, `src/server/storage/sign.ts`, `GET /api/files/signed-url`.
- `useSignedUrl` + skeleton/retry in lead attachments, project files, client docs (CRM and portal read path).
- Uploads store `storage_path`. Server validates size/mime and `created_by`. Stop `getPublicUrl` on those three buckets.
- Tell the user if `UPDATE storage.buckets SET public = false` fails and they must toggle in the dashboard.

**Stop after Phase 1.** Include rollback: buckets public again + `file_url`.

## Phase 2 — Notifications gap-fill

**Goal:** extend the existing in-app system. Do not recreate the bell, panel, or `/notifications` page.

Already present: table, realtime, header badge, panel, page, `createNotification`, actor self-skip.

Gaps to close:

- Add missing columns only if discovery shows they are absent. Prefer existing reference navigation unless a relative `link` is clearly needed.
- Enum migration (own file) for missing types: `lead_inbound`, `lead_replied`, `booking_created`, `booking_cancelled`, `import_completed`, `enrollment_assigned`.
- Add `notify()` / `notifyRole()` wrappers, plus stubs for later phases.
- Confirm task/calendar/ticket/lead-assign events already fire; fill any hole.
- UI: Today/Earlier grouping if missing; infinite scroll page size 30 if needed; type filter if missing.
- Disable **team** notification emails. Keep client emails.
- 6B.5 later: `blog_subscribe` must **not** notify admins.

**Stop after Phase 2.**

## Phase 3 — Team management gap-fill

**Goal:** close spec gaps on the existing `/team` page. Do not rebuild invite/deactivate from scratch.

Gaps to close:

- Table columns: assigned open leads, open tasks, last sign-in via service client.
- Invite: explicit confirm checkbox before inviting an admin; resend invite.
- Last-active-admin guard on demote/deactivate.
- Deactivate modal: required reassignment target; move open leads and tasks; then ban.
- Assignee pickers: active members only.
- Login copy for deactivated users if the current `account_inactive` message is unclear.

**Stop after Phase 3.**

## Phase 4 — Leads schema and pipeline scale

**Goal:** outreach columns, hidden raw/enriched leads, paginated pipeline, contacts, DNC.

Migrations (enums first, own file):

- New outreach enums from the master spec.
- Source enum: add `cal_booking`, `csv_import`, `cold_email` only.
- Additive `leads` columns from master spec 4.3. Default existing rows to `outreach_status='qualified'`.
- Relax NOT NULL on `contact_name` and `created_by`. App zod still requires them on manual create.
- Backfill `email_normalized` and `domain`. Unique email index only if zero duplicates.
- `lead_contacts` + RLS via `can_access_lead`.
- Hide `raw`/`enriched` in RLS for members as well as in queries.

App:

- Rewrite `getLeads` to paginated `{ data, total, page, pageSize }` with `view: pipeline | prospects`.
- Kanban: grouped counts + 25 cards + Load more. List: 50/page.
- Filter every lead query: dashboard, reports, calendar follow-ups, KPIs.
- Pipeline | Prospects switcher for admin/manager. Prospects can be a stub table in this phase.
- Drawer badges, Source & Outreach section, Contacts CRUD, DNC toggle for admin/manager.
- Manual create: optional job title, country, industry, website/domain, LinkedIn.

**Stop after Phase 4.** Existing pipeline counts must stay the same.

## Phase 5 — Public intake, Cal.com, bookings

**Goal:** CRM-side public APIs. Marketing site stays in the other repo. Keep the intake contract backwards compatible so 6B.5 can extend it.

- Bypass auth in [src/proxy.ts](src/proxy.ts) for `/api/public/*` and `/api/webhooks/*` only.
- Tables: `intake_submissions`, `bookings`, `rate_limits`.
- `src/lib/leads/normalize.ts` (phone via new `libphonenumber-js`).
- `POST /api/public/intake` with CORS, honeypot, optional Turnstile, rate limit, match-or-create, generic `{ ok: true }`. Treat current website contact as the later `contact_page` path; `source='website'`.
- `POST /api/webhooks/calcom`: raw body HMAC, idempotent upsert, match-or-create.
- Lead drawer Bookings section. Calendar read-only booking entries for admin/manager.
- Settings Integrations card: webhook URLs, secret-configured booleans, last 20 intake rows. Leave room for 6B.6 CAPI status on the same card.
- Write [docs/intake-api.md](docs/intake-api.md).
- Until Phase 6 scoring exists, new intake leads get `outreach_score=60`.

**Stop after Phase 5.**

## Phase 6 — Import, scoring, prospects, suppression

**Goal:** CSV pipeline for admin/manager. Members blocked in proxy and API. Build this so 6B can extend field maps, presets, and scoring without rewriting the wizard.

- Tables: `import_batches`, `suppression_list`. FK `leads.import_batch_id`.
- Add `papaparse` and `@types/papaparse`. Finish normalize helpers.
- `src/lib/leads/scoring.ts` + `src/constants/scoring.ts`. `rescoreLead`. Auto-promote `enriched → qualified` at score >= 40.
- `/leads/import` wizard, `/leads/import/history`, full Prospects view, `/leads/suppression`.
- CSV export admin/manager only. Member API 403.
- Wire Phase 4 DNC to suppression. Wire Phase 5 intake scoring/suppression.
- `DEFAULT_PHONE_COUNTRY` default `US`.
- Keep import mapping, scoring constants, and Prospects bulk-action slots easy to extend in 6B.

**Stop after Phase 6.**

## Phase 6B.1 — Segments, signals, verification schema

**Goal:** add per-lead signal fields. Still one `leads` table.

Discover Phase 4/6 `leads` columns, source enum, scoring constants, import field list.

Migrations:

- Own enum file: `lead_segment`, `landing_page_type`, `funding_stage`, `email_status`.
- Source enum: add missing 6B values listed in Decisions.
- Additive `leads` columns from 6B.1: segment/sub_niche, Meta ads, landing page, Google Maps, funding, `facebook_url`, email verification, `source_signal`, `signal_payload`.
- `lead_contacts`: `email_status`, `email_verified_at`.
- Indexes from the spec. Unique `google_place_id` / `meta_page_id` only if diagnostics show zero duplicates.
- Backfill: existing rows `segment='other'`, emails stay `unverified`. Report counts.

App in this sub-phase: types, labels, drawer readouts for the new fields. No import presets yet.

**Stop after 6B.1.**

## Phase 6B.2 — Import presets, signal mapping, Ad Library grouping

**Blocked until sample CSVs arrive.** Ask for Apify Google Maps, Apify Meta Ad Library, Apollo, and Funded SaaS sheet exports. Do not guess headers.

- Extend import wizard mappable fields with every 6B.1 column. Batch defaults: `segment`, `sub_niche`.
- Code presets in `src/constants/import-presets.ts`. Optional saved presets in `import_presets` (staff RLS).
- Transform `group_by_page` for Ad Library: one lead per page, ads count, landing URL, ad copy sample.
- `src/lib/leads/landing.ts` classifier, no network.
- `src/lib/leads/signal.ts` builds `source_signal` when import does not provide one. Never invent missing facts. Admin/manager can edit the line; log activity.
- Show `source_signal` on prospect rows and lead cards.
- Report Back lists real CSV headers and final mappings.

**Stop after 6B.2.**

## Phase 6B.3 — Segment-aware scoring

- Extend `src/constants/scoring.ts` and `scoreLead()` with 6B.3 rules per segment.
- Keep Phase 6 generic rules. Replace “valid business email +10” with `email_status` rules once status is not `unverified`.
- Re-score on 6B.1 field edits and later verification import.
- Breakdown tooltip lists each rule hit. Admin Re-score all covers new rules.

**Stop after 6B.3.**

## Phase 6B.4 — Email verification flow

Verification stays outside the CRM. No verifier API.

- Prospects bulk **Export for verification**: emails only, `unverified`/`unknown`.
- `/leads/verification`: upload results CSV, map email + result, update leads and contacts, re-score, summary.
- `invalid` adds email-channel suppression reason `manual`, source `verification`.
- Record the Phase 7 rules now in comments/constants: skip email steps for `invalid`; preflight “email not verified”; queue banner; members cannot Done unverified email; admin/manager confirm override; Settings toggle default on. Implement the queue/settings behavior in Phase 7 if those screens do not exist yet.

**Stop after 6B.4.**

## Phase 6B.5 — Public intake extensions

Needs Phase 5 live. Extend `POST /api/public/intake` without breaking old payloads.

- Optional fields: `form_id` (`contact_page` | `offer_doc` | `blog_subscribe`), `offer`, `meta_event_id`, `fbp`, `fbc`.
- Validation and lead handling by form, as in 6B.5.
- `offer_doc` sources `offer_doc`; `blog_subscribe` sources `blog_subscribe` and `outreach_status='nurture'`, no admin notify.
- `contact_page` stays Phase 5 behavior, plus segment from `SERVICE_INTEREST_SEGMENT`. Map current SaaS-like values (`saas_mvp`, `workflow_automation`, `custom_crm`, `ai_agents`, `tech_retainer`) in that constant; leave `other` as `other` unless later changed.
- Store `meta_event_id`, `fbp`, `fbc`, IP, user agent only on `intake_submissions.payload`. Raw IP only until CAPI finishes or 7-day scrub.
- Update [docs/intake-api.md](docs/intake-api.md).

**Stop after 6B.5.**

## Phase 6B.6 — Meta Conversions API

- Env: `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, optional `META_CAPI_TEST_EVENT_CODE`, `META_GRAPH_API_VERSION`. Missing ID/token = no-op, Settings “Not configured”.
- `src/server/meta/capi.ts`. Verify current Meta docs before coding; quote sections in the Report Back.
- Send only for website-form leads (`contact_page`, `offer_doc`) or Cal.com bookings. Never for import, outreach, manual, or `blog_subscribe`.
- Use `after()` so intake/webhook still return quickly. Timeout, retries, then mark failed.
- Events: intake `Lead`; Cal.com `Schedule`. No won-stage offline conversion in this phase.
- Table `capi_events`, admin select only.
- Settings Integrations: configured yes/no, test mode, last 20 events, admin “Send test event”.

**Stop after 6B.6.**

## Phase 6B.7 — AI first lines

Same copy-paste pattern as Docs. No LLM API.

- Add `custom_line`, `custom_line_status`, `custom_line_updated_by`, `custom_line_updated_at` on `leads` because Phase 7 is not built yet.
- Prospects bulk **First lines: copy AI prompt** (max 25). Prompt from `src/constants/first-line-prompt.ts`. No email, phone, or notes.
- **Paste AI lines** modal: validate JSON, preview/edit, save `draft`, approve per row or all shown. Members approve only own assigned leads.
- Phase 7 will add `{{custom_line}}`, `{{signal}}`, `{{round}}`, `{{ad_count}}`, `{{city}}`, `{{sub_niche}}` and block queue Done until `custom_line` is approved when the template uses it. If Phase 7 enrollments UI is absent, defer that table’s bulk action to Phase 7.

**Stop after 6B.7.**

## Phase 7 — Manual outreach sequencer

**Goal:** campaigns, enrollments, Today queue, touch ledger. No sending, no Gmail, no cron. Honor 6B.4 and 6B.7.

- Tables and trigger `refresh_lead_touch_stats` from master spec 7.1–7.2.
- Template engine includes 6B.7 variables. Unapproved `{{custom_line}}` blocks Done like a missing variable.
- Enroll skips / preflight counts include 6B.4 email verification rules.
- Today queue email cards: amber “Email not verified”; members cannot Done; admin/manager confirm override. Settings toggle “Require verified email for email steps” default on.
- Enroll/queue/complete/reply/bounce/unsubscribe/DNC/booked as in master spec.
- Screenshots reuse private `lead-attachments` at `outreach/{lead_id}/...`.
- Nav: Outreach for all staff; Campaigns and Suppression for admin/manager.
- Lead drawer Outreach tab. Conversation tab stays for internal notes.
- Campaign enrollments table: first-line copy/paste/approve actions from 6B.7.
- Settings Outreach tab: caps, warm-up, verified-email toggle.
- Compliance helper text on campaign create (CASL / Spam Act).
- Wire Phase 5 booking/intake pause-enrollment guards.

**Stop after Phase 7.**

## Phase 8 — Dashboard and reports on real data

**Goal:** role-scoped live numbers. Exclude hidden outreach statuses.

- Dashboard KPIs and Outreach today card via count/head queries.
- Add a blog-subscribe daily count from 6B.5 (`source='blog_subscribe'`), with no inbound notification spam.
- Admin `/reports` date range + SQL report functions with `is_admin()` checks.
- Optional later: verification status and CAPI send/fail counts. Do not invent metrics the specs did not ask for beyond the blog-subscribe daily count.
- `recharts` is already installed. Theme from CSS variables.
- Dev-only seed SQL, clearly marked.
- Member sees own numbers. Manager sees dashboard, not `/reports`.

**Stop after Phase 8.**

## Per-phase execution checklist

For every phase or 6B sub-phase after approval:

1. Schema discovery (master spec 0.4) and a short file plan.
2. Migrations the user runs, in order, then typegen: `npx supabase gen types typescript --project-id <id> > src/types/database.types.ts`.
3. Implement only that phase.
4. `npx tsc --noEmit` and `npm run lint` with zero errors.
5. Browser-verify the phase UI paths for admin, manager, and member where the matrix requires it.
6. Commit only that phase's files, after `tsc` and lint pass. One commit per phase or 6B sub-phase. Message focuses on why, for example `Phase 1: serve lead files through signed URLs`. Do not commit secrets. Do not push unless asked. The docs-only first step is its own commit.
7. Report Back in master spec 0.6 format, plus 6B extras when relevant (CSV headers, CAPI doc refs), and include the commit hash. Wait for the next Start command.

## Out of scope

Gmail/auto-send, client portal features, team email, third-party enrichment APIs, calling Apify/Apollo/Clay/verifier APIs from the CRM, LLM API calls, cron/workers, Playwright E2E, website/marketing-site code, Meta offline conversions for won deals.
