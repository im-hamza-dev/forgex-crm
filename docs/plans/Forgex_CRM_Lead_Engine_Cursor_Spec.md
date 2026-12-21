# FORGEX CRM: LEAD ENGINE MASTER SPEC FOR CURSOR

You are extending an existing, deployed Next.js 16 + Supabase CRM ("Forgex CRM"). This document is split into phases. **Implement ONE phase at a time**. When I say "Start Phase N", do only that phase, then stop and give the Report Back (section 0.6). Never start the next phase on your own. Never refactor code outside the phase's scope.

---

## 0. GLOBAL RULES (apply to every phase)

### 0.1 Stack and conventions (already in the repo, do not change)
- Next.js 16.3 App Router (Turbopack), TypeScript strict, **no `any`** (use `unknown` and narrow). Alias `@/*` -> `./src/*`.
- Supabase (Postgres, RLS, Realtime, Storage), `@supabase/ssr`. Three clients:
  - browser: `createClient` from `@/lib/supabase/client`
  - server (RLS applies): `createClient` from `@/lib/supabase/server`
  - service (bypasses RLS): `createServiceClient` from `@/lib/supabase/service`
- Tailwind v3 + CSS variables only (tokens in `src/styles/forgex-brand.css`). Never hardcode colors. Do NOT edit anything in `src/components/ui/`.
- Zustand (auth store), React Query for ALL data fetching, react-hook-form + zod, lucide-react.
- Next 16: middleware is `src/proxy.ts` exporting `proxy`. Route `params` is a Promise: `await params`.
- Windows/PowerShell dev machine: never output `grep`, `rm -rf`, `&&` chains that break in PowerShell. Use `Get-ChildItem -Recurse | Select-String` if you need to search.

### 0.2 Patterns that are mandatory
- Every server function starts with `requireRole([...])` or `requireSession()`. Permissions are enforced in server code AND in RLS. Never trust the client.
- API routes: `try { ...; return ok(data) } catch (e) { return handleRouteError(e) }`, `badRequest(...)` for zod failures. Reuse the existing `ok`/`badRequest`/`handleRouteError` helpers.
- Cross-user profile joins (names, avatars) must use the **service client** (RLS blocks cross-user profile reads).
- React Query: query keys live in `src/lib/query/keys.ts`. Invalidate with `{ queryKey: keys.x.all, exact: false }`. Every mutation has a loading state and a success/error toast.
- Every delete uses a confirmation modal. Every list has loading, empty and error states.
- `e.stopPropagation()` on every clickable element inside a clickable row/card.
- Validate UUIDs (regex guard) on every dynamic route/param; `notFound()` otherwise.
- Activity: every meaningful lead change writes to `lead_activity`.
- Non-owners / read-only roles get read-only UI with a banner (existing pattern in blog/docs).
- New feature code goes in: `src/server/<feature>/`, `src/hooks/use<Feature>.ts`, `src/components/<feature>/`, `src/types/<feature>.ts`, `src/lib/<feature>-permissions.ts`, `src/app/api/<feature>/...`.

### 0.3 Roles
| Role | Summary |
|---|---|
| admin | Everything |
| manager | All leads/prospects, campaigns, outreach (all), projects, tasks, blog, calendar, docs, settings. No Reports, no Team |
| member (Lead Generator, e.g. Sidra) | Only leads assigned to or created by her, own tasks, own Today queue, docs read-only. No import, export, delete, campaign create, suppression management |
| client | Portal only (NOT part of this spec) |

### 0.4 Database rules
- **Before writing any SQL, discover the real schema.** Read `src/types/database.types.ts`, all files in `supabase/migrations/` (if present) and the existing `src/server/leads/*`. List the actual: `leads` columns and constraints, enum values (`lead_stage`, `lead_status`, `lead_priority`, the lead **source** enum or text column), `notifications` columns, storage policies, and existing SQL helper functions (anything like `is_admin()`, `current_user_role()`). **Reuse existing helpers; only create new ones if missing.** Put your findings at the top of your Report Back.
- Write migrations as numbered SQL files in `supabase/migrations/` (create the folder if missing) named `YYYYMMDDHHMM_<phase>_<name>.sql`. I run them manually in the Supabase SQL editor, so each file must be **idempotent** (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `CREATE OR REPLACE`).
- `ALTER TYPE ... ADD VALUE` cannot run inside a transaction block together with its usage. Put enum additions in their own migration file, separate from anything that uses the new values.
- RLS must be enabled on every new table, with explicit policies per role. Default deny.
- Storage buckets cannot be created reliably by SQL in this project. If a bucket is needed, tell me to create it in the dashboard; do not try to `INSERT INTO storage.buckets`.
- After each migration phase, tell me to run: `npx supabase gen types typescript --project-id <id> > src/types/database.types.ts` (or the equivalent we already use) and then update the TypeScript types.
- Never drop a column or table. Additive changes only. Never edit a past migration.

### 0.5 Environment variables
Add every new variable to `.env.example` with a comment, and read them through one typed module `src/lib/env.server.ts` (server-only). Never expose secrets with `NEXT_PUBLIC_`.

### 0.6 REPORT BACK format (end of every phase)
1. Schema findings (only Phase 1, plus anything surprising later).
2. Files created / modified (grouped).
3. Migration files to run, in order, and the exact order of steps for me.
4. New env vars.
5. Assumptions you made (bullet list; keep minimal and flag anything that changes behavior).
6. Manual test checklist for admin, manager, member (copy the phase's test matrix and mark expected results).
7. `npx tsc --noEmit` and `npm run lint` results. Both must pass with zero errors before you report.

---

## PHASE 0: Finish pending Docs fixes (small, do first)

Context: Docs has an AI formatting panel. The user pastes TipTap JSON produced by an external LLM and clicks Insert.

1. `RichDocEditor` exposes a handle via `forwardRef` + `useImperativeHandle`: `{ insertContent(json: JSONContent): void; getContent(): JSONContent }`. `DocEditor` and `ClientDocEditor` hold an `editorRef` and pass it to `AiPromptPanel`'s insert callback. Insert must call `editor.commands.setContent(json)` (NOT React state). Keep the `useImperativeHandle` deps array consistent between renders (or omit it) to remove the "changing deps argument" warning.
2. Create `src/lib/tiptap/sanitize.ts` exporting `sanitizeTiptapJson(input: unknown): JSONContent`:
   - recursively drop `{ type: 'text' }` nodes whose `text` is empty or missing;
   - drop empty `content: []` arrays on nodes that require children is NOT allowed to be empty (keep valid empty paragraphs as `{type:'paragraph'}`);
   - ensure root is `{ type: 'doc', content: [...] }` (wrap a bare array of blocks);
   - strip unknown node types by unwrapping their children;
   - never throw: return a valid doc or throw a typed `InvalidTiptapJsonError`.
   Insert flow: parse JSON -> sanitize -> `setContent` inside try/catch -> friendly toast on failure ("That JSON couldn't be read. Check it is valid TipTap JSON."). No raw `RangeError` should ever reach the user.
3. Restore the full AI system prompt in `AiPromptPanel` (move it to `src/constants/docs-ai-prompt.ts`). It must: define the exact allowed node/mark types (doc, paragraph, heading levels 1-4, bulletList, orderedList, listItem, taskList, taskItem, blockquote, codeBlock, horizontalRule, table/tableRow/tableHeader/tableCell, text; marks bold/italic/underline/strike/code/link/highlight/textStyle/subscript/superscript), **forbid empty text nodes**, require output as a single JSON object with no markdown fences or commentary, and include one short example output.
4. Add a unit-style test file for `sanitizeTiptapJson` if the repo has a test runner; otherwise skip tests and list sample inputs in the Report Back.

Test: paste JSON containing an empty text node, a bare array, and a valid doc into Admin internal doc and client doc editors: all three insert without console errors.

---

## PHASE 1: STORAGE PRIVACY (security fix, must ship before more attachments are added)

### Problem
Buckets `lead-attachments`, `project-files`, `client-documents` are public and storage policies let any authenticated user read everything. Files are referenced by permanent public URLs in `file_url` columns.

### Decisions
- Make private: `lead-attachments`, `project-files`, `client-documents`.
- **`blog-covers` stays public** (images are shown on the public website).
- Outreach screenshots (Phase 7) will reuse `lead-attachments` under the prefix `outreach/{lead_id}/`. No new bucket.
- Store **storage paths**, never public URLs. Serve files only through short-lived signed URLs minted by the server after an authorization check.

### 1.1 Path convention
- lead-attachments: `{lead_id}/{uuid}-{sanitizedFilename}` and `outreach/{lead_id}/{uuid}-{filename}`
- project-files: `{project_id}/{uuid}-{filename}`
- client-documents: `{client_document_id or account_id}/{uuid}-{filename}`
Create `src/lib/storage/paths.ts` with `buildStoragePath(kind, parentId, filename)` and `sanitizeFilename` (letters, digits, `.`, `_`, `-`; max 100 chars).

### 1.2 Migration A: columns and backfill (`..._p1_storage_paths.sql`)
- Add `storage_path text` to `lead_attachments`, `project_files`, and to the client documents table/columns that store a file (discover which; if client docs are rich-text only, skip and report).
- Backfill by parsing the existing public URL: everything after `/storage/v1/object/public/<bucket>/` (URL-decoded). Provide a `SELECT` dry-run query first (in a comment) that lists rows whose URL cannot be parsed. Do not overwrite or drop `file_url`; keep it for rollback.
- Add a CHECK-less NOT VALID approach: do not make `storage_path` NOT NULL yet.

### 1.3 Migration B: private buckets and role-aware policies (`..._p1_storage_policies.sql`)
- `UPDATE storage.buckets SET public = false WHERE id IN ('lead-attachments','project-files','client-documents');` (if this fails, tell me to toggle in dashboard).
- Create (or reuse) SQL helpers: `is_admin()`, `is_staff()` (admin or manager), and `can_access_lead(lead_id uuid)` as `SECURITY DEFINER`, `STABLE`, `SET search_path = public`: true if admin/manager, or member where `leads.assigned_to = auth.uid()` or `leads.created_by = auth.uid()`. Same for `can_access_project(project_id uuid)` (admin/manager, or project member).
- Drop the old permissive storage policies for these three buckets (list their names from discovery; use `DROP POLICY IF EXISTS`). New policies on `storage.objects`:
  - lead-attachments: SELECT/INSERT/UPDATE/DELETE allowed when `can_access_lead(((storage.foldername(name))[1])::uuid)` for normal paths, and for `outreach/` paths use the second folder segment. Handle the case where the first segment is not a UUID safely (use a safe-cast helper, never raise).
  - project-files: staff only, via `can_access_project`. Members have no access unless they are project members.
  - client-documents: staff only for now (admin all; manager read). The portal will add client policies later.
  - Only admin may DELETE in project-files and client-documents; lead attachment delete: admin any, manager own uploads, member none (match existing app rules).
- blog-covers: leave as is, but INSERT/UPDATE/DELETE only for admin/manager.

### 1.4 Server: signed URL service
- `src/server/storage/sign.ts`: `getSignedFileUrl({ resource, id, download?: boolean })` where `resource` is `'lead_attachment' | 'project_file' | 'client_document' | 'outreach_screenshot'`.
  1. `requireSession()`.
  2. Load the parent row with the **RLS-enabled server client** by `id`. If no row is returned, throw 404 (RLS already enforced access).
  3. Read `storage_path` (fall back to parsing `file_url` if `storage_path` is null, for safety).
  4. Use the service client `storage.from(bucket).createSignedUrl(path, 300, { download })`.
  5. Return `{ url, expiresAt }`.
- Route: `GET /api/files/signed-url?resource=...&id=...&download=1`. zod-validate, UUID guard. **Never accept a raw bucket/path from the client.**
- Hook `useSignedUrl(resource, id)` (React Query, `staleTime` 4 min, refetch on focus off). Helper `openSignedFile()` for downloads.
- Uploads: keep browser uploads, but the server must record `storage_path` (not a public URL). Update the upload code paths for lead attachments and project files to store `storage_path` and stop calling `getPublicUrl`. Add a server route or server action to create the DB row so `created_by` and size/mime are validated (max 25 MB; allowed mime: pdf, png, jpg, webp, docx, xlsx, pptx, txt, csv, zip).

### 1.5 UI updates
Find every consumer of `file_url` / `getPublicUrl` (search the repo) and switch it to `useSignedUrl`: lead attachment list + preview modal (PDF/image), project Files tab + preview, client document files. Show a skeleton while the URL loads and a retry button if it expires.

### 1.6 Test matrix
| Test | admin | manager | member |
|---|---|---|---|
| Open an existing lead attachment (backfilled) | works | works | works only on own lead |
| Paste old public URL of a lead-attachment in a new tab | 400/403 | 400/403 | 400/403 |
| Upload new attachment, preview, download | works | works | works on own lead |
| Member opens signed-URL route for another user's lead attachment id | n/a | n/a | 404 |
| Project file preview | works | works | no access |
| Blog cover on blog list and public site | works | works | n/a |
| Signed URL after 5 min | expired, UI refetches | | |

Provide a rollback note: re-set buckets to public and use `file_url`.

---

## PHASE 2: NOTIFICATIONS (in-app only)

Rule: **team notifications stay in-app only. No emails to team members.**

### 2.1 Schema (discover existing `notifications` table first; extend, do not recreate)
Needed columns: `id, user_id (recipient), type (enum or text), title, body, link (relative url), reference_type, reference_id, actor_id (nullable), is_read bool default false, read_at, created_at`. Add missing ones. Extend the type enum with: `lead_assigned, lead_inbound, lead_replied, booking_created, booking_cancelled, import_completed, task_assigned, task_due, calendar_assigned, ticket_reply, enrollment_assigned`. (Enum additions in their own migration file.)
- RLS: user SELECT/UPDATE own rows only (update limited to `is_read, read_at`); INSERT only by service role. Index `(user_id, is_read, created_at desc)`.
- Enable Realtime on the table (`ALTER PUBLICATION supabase_realtime ADD TABLE notifications` if not present).

### 2.2 Server
`src/server/notifications/create.ts`: `notify({ userIds, type, title, body, link, referenceType, referenceId, actorId })`. Rules: dedupe recipients, **never notify the actor of their own action**, skip inactive users, batch insert, swallow-and-log errors (a notification failure must never fail the main action). `notifyRole(roles[], ...)` helper for "all admins and managers".
Wire these events (find the existing mutation functions and add one call each):
- Task assigned/reassigned -> assignee.
- Calendar entry assigned -> assignee.
- Client ticket reply -> project team.
- Lead assigned/reassigned -> new assignee.
- (Hooks to be called by later phases) inbound lead, booking created/cancelled, lead replied, import completed, enrollment assigned. Create the helper functions now (`notifyInboundLead`, etc.) but they are called in Phases 5-7.

### 2.3 UI
- Bell icon in the dashboard header with unread count badge (cap display at 99+). Popover with the latest 20, grouped Today/Earlier, per-type icon, relative time, unread dot. Click = mark read + navigate to `link`. "Mark all read".
- `/notifications` page: full list with infinite scroll (page size 30), filter All/Unread, type filter, delete is not needed.
- Realtime: subscribe via the browser client to INSERTs for `user_id = me`; on event, invalidate the notifications queries and show a toast for new items. Unsubscribe on unmount. Do not create duplicate channels on re-render.

### 2.4 Test matrix
Assign a task as admin to manager -> manager gets bell +1 live without refresh; admin gets none. Member cannot read others' notifications (try via API). Mark read/all read persist after refresh. Deep link navigates correctly.

---

## PHASE 3: TEAM MANAGEMENT (admin only)

Route `/team` (already gated to admin in `proxy`).

### 3.1 Schema
Add to `profiles` (discover first): `is_active boolean not null default true`, `deactivated_at timestamptz`, `invited_at`, `last_seen_at` (optional). Backfill `is_active = true`.

### 3.2 Features
- Table: avatar, name, email, role badge, status (Active / Invited (pending) / Deactivated), assigned open leads count, open tasks count, last sign-in (from `auth.users.last_sign_in_at` via service client).
- **Invite member** modal: email, full name, role (manager/member; admin only via an explicit confirm checkbox). Uses `inviteUserByEmail` with `invited_role` metadata (existing trigger `handle_new_user` casts to `team_role`). Resend invite action for pending users.
- **Change role**: dropdown with confirm modal. Rules: cannot change your own role; there must always be at least one active admin.
- **Deactivate**: confirm modal with a required "Reassign their open leads and tasks to" select (default: me). Action: set `is_active=false`, reassign leads/tasks in one transaction-like server function, ban the auth user (`auth.admin.updateUserById(id, { ban_duration: '876000h' })`), end their sessions. **Reactivate** reverses ban and flag.
- Enforce `is_active` in `proxy.ts` and the OAuth callback (inactive profile -> sign out and redirect to `/login?error=deactivated`). Show a clear message on the login page.
- Lead assignee pickers everywhere must list active members only.
- Member list API uses the service client; every endpoint `requireRole(['admin'])`.

### 3.3 Test matrix
Invite a new member (Sidra) -> she accepts, lands as `member`, sees only her leads. Manager opening `/team` is redirected. Cannot demote the last admin. Deactivated user cannot log in via password or Google, and their leads moved to the chosen owner. Reactivate restores access.

---

## PHASE 4: LEADS SCHEMA MIGRATION AND PIPELINE CHANGES

### 4.1 Decisions (do not deviate)
- Everything stays in `leads`. No separate prospects table.
- Keep the existing 7 sales stages unchanged. Outreach progress lives in new columns.
- Keep our column name `company` (not `company_name`). The existing 1-10 `lead_score` and its dots UI stay untouched; new `outreach_score` is separate (0-100).
- Raw/enriched imports are **hidden** from Kanban, list, KPIs, member views and calendar until promoted.

### 4.2 New enums (own migration file, run first)
```sql
CREATE TYPE outreach_status AS ENUM ('raw','enriched','qualified','in_sequence','replied','booked','nurture','dead','do_not_contact');
CREATE TYPE enrichment_stage AS ENUM ('none','pending','done','failed');
CREATE TYPE outreach_channel AS ENUM ('email','linkedin_connect','linkedin_dm','linkedin_comment','instagram_dm','instagram_comment','facebook_dm','whatsapp','sms','call','other');
CREATE TYPE touch_direction AS ENUM ('outbound','inbound');
CREATE TYPE touch_status AS ENUM ('scheduled','done','skipped','failed');
CREATE TYPE touch_outcome AS ENUM ('no_answer','voicemail','replied','positive','not_interested','wrong_person','bounced','booked','unsubscribed');
```
(Use `DO $$ ... EXCEPTION WHEN duplicate_object` wrappers for idempotency.) Visible statuses = everything except `raw` and `enriched`. Hidden constant: `HIDDEN_OUTREACH_STATUSES` in `src/constants/outreach.ts`.

**Lead source enum:** discover the real source type. Add (only those missing) via `ALTER TYPE ... ADD VALUE IF NOT EXISTS`: `website_form`, `cal_booking`, `csv_import`, `linkedin`, `instagram`, `cold_email`, `referral`. If `source` is plain text, skip and report. Update every source dropdown/label map in the UI.

### 4.3 Leads columns (idempotent `ALTER TABLE leads ADD COLUMN IF NOT EXISTS`)
- `outreach_status outreach_status not null default 'qualified'` (existing rows backfill to `qualified`, so nothing disappears).
- `enrichment_stage enrichment_stage not null default 'none'`
- `outreach_score int not null default 0 check (outreach_score between 0 and 100)`, `score_breakdown jsonb`, `score_updated_at timestamptz`
- Identity/dedupe: `email_normalized text`, `phone_e164 text`, `domain text`, `linkedin_url text`, `instagram_handle text`, `country text`, `industry text`, `company_size text`, `job_title text`
- Origin: `created_via text not null default 'manual' check (created_via in ('manual','import','intake_form','cal_booking','api'))`, `import_batch_id uuid` (FK added in Phase 6), `utm_source, utm_medium, utm_campaign, utm_term, utm_content, referrer, landing_page text`
- Consent: `consent_marketing boolean`, `consent_at timestamptz`, `consent_source text`, `do_not_contact boolean not null default false`, `do_not_contact_reason text`
- Touch stats (maintained by trigger in Phase 7): `last_touch_at timestamptz`, `last_touch_channel outreach_channel`, `touch_count int not null default 0`, `channels_touched outreach_channel[] not null default '{}'`, `next_touch_at timestamptz`, `last_inbound_at timestamptz`
- **Relax NOT NULL** on `contact_name` and `created_by` (imports and public intake have no creator). Keep app-level required validation for manual creation (zod) so UI behavior is unchanged. Wherever the UI reads `created_by` or `contact_name`, handle null ("System" / company name fallback).
- Backfill: `email_normalized = lower(trim(email))`, `domain` from website/email domain (skip free providers: gmail, yahoo, outlook, hotmail, icloud, proton, aol, live, msn).
- Indexes: `(outreach_status)`, `(assigned_to, outreach_status)`, `(outreach_score desc)`, `(import_batch_id)`, `(email_normalized)`, `(phone_e164)`, `(domain)`, trigram GIN (`pg_trgm`, enable extension) on `company`, `contact_name`, `email` for search.
- Duplicates: first run a diagnostic query listing duplicate `email_normalized` / `domain` groups (in comments and in the Report Back). Create the **unique partial index** `leads_email_normalized_uidx ON leads(email_normalized) WHERE email_normalized IS NOT NULL` only if there are zero duplicates; otherwise create a non-unique index and tell me how many duplicates exist. Domain gets a plain index (a company may legitimately have several contacts; contacts go to `lead_contacts`).

### 4.4 `lead_contacts` table
`id, lead_id (FK cascade), name, job_title, email, email_normalized, phone_e164, linkedin_url, is_primary bool, do_not_contact bool, created_at`. Unique `(lead_id, email_normalized)` where not null. RLS: select/insert/update through `can_access_lead(lead_id)`; delete admin/manager. UI: Overview tab gets a "Contacts" section (list, add, edit, set primary, delete with confirm). The legacy `contact_name/email/phone` on the lead remains the primary contact.

### 4.5 Server functions and UI
- **Rewrite `getLeads`** for scale: parameters `{ page, pageSize (default 50, max 200), search, stage, status, priority, assignee, outreachStatus[], view: 'pipeline' | 'prospects', minScore, sort }`, returns `{ data, total, page, pageSize }`. Search is server-side `ilike` over company, contact_name, email, domain (debounced 300 ms on client). `view: 'pipeline'` always applies `outreach_status NOT IN (raw, enriched)`; `view: 'prospects'` is admin/manager only (`requireRole`) and returns `raw`/`enriched`. Members: scoped to assigned/created, and can never see raw/enriched even if assigned.
- **Kanban**: per-stage counts via a separate grouped count query; each column loads 25 cards with "Load more". Stage drag/drop behavior unchanged.
- **List view**: real pagination controls (50 per page), sortable by created, score, last touch.
- **KPIs, calendar follow-ups, dashboard counts** must exclude hidden statuses (search every place that queries `leads` and add the filter; list them in the Report Back).
- Lead card/drawer: show `outreach_status` badge, `outreach_score` badge with tier (hot >= 70, warm 40-69, cold < 40, from `src/constants/scoring.ts`), source badge. Overview gets a collapsible "Source & Outreach" section (read-only for member): created_via, utm fields, consent, DNC flag (admin/manager can toggle DNC with reason; toggling writes activity and, if turned on, adds the email to the suppression list once Phase 6 exists).
- **Views switcher** (admin/manager) on `/leads`: `Pipeline | Prospects`. Prospects UI is built in Phase 6; in this phase render a stub that says "No prospects yet" if count is 0 and shows the paginated table otherwise.
- `lead_activity`: new action types `outreach_status_changed`, `score_updated`, `contact_added`, `dnc_set`.
- Update the manual "New lead" form: new optional fields (job title, country, industry, website/domain, LinkedIn), same required fields as today; manual leads get `created_via='manual'`, `outreach_status='qualified'`.

### 4.6 Test matrix
| Test | admin | manager | member |
|---|---|---|---|
| Existing leads still appear on Kanban/list with same counts | yes | yes | own only |
| Pagination, search "acme" (company/email/domain) | yes | yes | own only |
| Insert a raw lead via SQL: not visible in Kanban, KPIs, calendar | hidden | hidden | hidden |
| Prospects view | visible | visible | no tab, API 403 |
| Add/edit contact | yes | yes | own leads |
| Toggle DNC with reason | yes | yes | no |
| Manual lead create | works | works | works (self-assigned) |

---

## PHASE 5: PUBLIC INTAKE API + CAL.COM WEBHOOK + BOOKINGS

The marketing website is a **separate repo**; it will call this API. Build the CRM side only, and document the contract in `docs/intake-api.md`.

### 5.1 Route protection
Public endpoints must bypass auth in `src/proxy.ts`: `/api/public/*` and `/api/webhooks/*`. Add them explicitly and keep every other route gated. These routes never read cookies/sessions and use only the service client.

### 5.2 Tables (migration `..._p5_intake_bookings.sql`)
```sql
intake_submissions(id uuid pk, form_id text, payload jsonb, ip_hash text, user_agent text,
  status text check (status in ('received','lead_created','lead_matched','rejected','spam')),
  reject_reason text, lead_id uuid null references leads on delete set null, created_at timestamptz default now());
bookings(id uuid pk, lead_id uuid references leads on delete set null, calcom_uid text unique not null,
  calcom_booking_id bigint, title text, start_at timestamptz not null, end_at timestamptz,
  timezone text, attendee_name text, attendee_email text, location text, meeting_url text,
  status text check (status in ('booked','rescheduled','cancelled','completed','no_show')) default 'booked',
  raw jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
rate_limits(key text, window_start timestamptz, count int, primary key(key, window_start));
```
RLS: `intake_submissions` admin select only; `bookings` select via `can_access_lead(lead_id)` (staff all; member own leads), no client writes; `rate_limits` no policies (service only). Index `bookings(start_at)`, `bookings(lead_id)`.

### 5.3 `POST /api/public/intake`
- CORS: allow origins from env `INTAKE_ALLOWED_ORIGINS` (comma list), handle `OPTIONS`. Reject unknown origins.
- Body zod schema (trim all strings, max lengths): `name` (req), `email` (req, valid), `company`, `phone`, `message` (max 4000), `service_interest`, `budget_range`, `timeline`, `consent` (boolean), `form_id`, `utm_source/medium/campaign/term/content`, `referrer`, `landing_page`, and a honeypot field `website_url_hp` (if non-empty: respond 200 with generic OK but store as `spam`, create no lead).
- Optional Cloudflare Turnstile: if `TURNSTILE_SECRET_KEY` is set, require and verify `turnstile_token`.
- Rate limit: hash IP (`sha256(ip + RATE_LIMIT_SALT)`), max 5 submissions per IP per 10 minutes and 3 per email per day via `rate_limits`; return 429 with `Retry-After`.
- Logic (service client, wrapped so partial failure is logged):
  1. Insert `intake_submissions` (status received).
  2. Normalize email/phone/domain (`src/lib/leads/normalize.ts`, built here, reused in Phase 6; phone via `libphonenumber-js`).
  3. Match existing lead by `email_normalized` (also `lead_contacts.email_normalized`). If matched: do NOT create a duplicate. Add a `lead_notes` entry (type Note, "Submitted website form: <message>"), set `last_inbound_at`, set `outreach_status='replied'` unless currently `do_not_contact`/`booked`, pause active enrollments (once Phase 7 exists; guard if table missing), log activity, notify assignee (or admins+managers if unassigned). Status `lead_matched`.
  4. If new: insert lead with `created_via='intake_form'`, `source='website_form'`, stage = first stage (`new` equivalent), `outreach_status='qualified'`, `assigned_to=null`, consent fields from payload (`consent_at=now()`, `consent_source=form_id`), UTM fields, `created_by=null`; compute `outreach_score` (function from Phase 6; until then set 60); `lead_activity` "Created from website form". Notify all admins+managers (`lead_inbound`). Status `lead_created`.
  5. If the lead/email is on suppression/`do_not_contact`: still record the submission and notify, but never auto-clear the DNC flag.
- Response: `{ ok: true }` only (never leak lead ids or whether the email existed).

### 5.4 `POST /api/webhooks/calcom`
- Read the **raw body** with `await req.text()` BEFORE parsing. Verify HMAC SHA-256 of the raw body with `CALCOM_WEBHOOK_SECRET` against header `x-cal-signature-256` using `crypto.timingSafeEqual`. Missing/invalid -> 401.
- Parse with a defensive zod schema using `.passthrough()`. Expected shape: `{ triggerEvent, createdAt, payload: { uid, bookingId, title, startTime, endTime, attendees: [{ name, email, timeZone }], organizer, location, videoCallData?, responses?, status } }`. **Verify field names against current Cal.com webhook docs before coding** and make every field optional except `triggerEvent`, `payload.uid`, attendee email and `startTime`.
- Handle `BOOKING_CREATED`, `BOOKING_RESCHEDULED`, `BOOKING_CANCELLED`, `MEETING_ENDED` (-> `completed`). Unknown events: 200 and ignore.
- Idempotent: upsert `bookings` on `calcom_uid`.
- On created/rescheduled: match lead by attendee email (leads then `lead_contacts`); if none, create lead (`created_via='cal_booking'`, `source='cal_booking'`, `outreach_status='booked'`, high score, company from `responses` if present). If matched: set `outreach_status='booked'`, move stage to the existing stage that represents a scheduled meeting/discovery call (discover the 7 stages; if none fits, leave stage unchanged and say so), pause active enrollments and set their `stop_reason='booked'` (guard if Phase 7 tables are missing). Add inbound touch row (channel `other`, outcome `booked`) when `outreach_touches` exists. Log activity, notify admins+managers+assignee (`booking_created`).
- Cancelled: booking status `cancelled`, activity, notify. Do not revert outreach_status automatically.
- Always return 200 quickly after a valid signature, even if downstream matching partially fails (log the error), so Cal.com does not retry-storm.

### 5.5 UI
- Lead drawer Overview: "Bookings" section (upcoming + past: date/time in the viewer's timezone, meeting link, status badge).
- **Content Calendar**: add `booking` as a read-only live system entry (source `bookings`), visible to admin/manager, click opens the lead drawer. Do NOT add lead `next_touch_at` entries.
- Notification types wired (Phase 2 helpers).
- `/settings` (admin): "Integrations" card showing webhook URLs to copy (intake + Cal.com), whether the secrets are configured (boolean only, never the value), and the last 20 intake submissions with status (admin only).

### 5.6 Env
`INTAKE_ALLOWED_ORIGINS`, `RATE_LIMIT_SALT`, `CALCOM_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY` (optional), `NEXT_PUBLIC_APP_URL`.

### 5.7 Test matrix
curl valid submission -> lead appears for admin/manager with notification; repeat same email -> no duplicate, note + notification; honeypot filled -> no lead; 6th request in 10 min -> 429; bad origin -> blocked. Cal.com: send signed test payload -> booking + lead; bad signature -> 401; replay same uid -> no duplicate; cancel -> status updates. Member sees bookings only for own leads. Public routes work while logged out; all other routes still redirect.

---

## PHASE 6: IMPORT PIPELINE, SCORING, PROSPECTS, SUPPRESSION LIST

### 6.1 Tables (migration `..._p6_import_suppression.sql`)
```sql
import_batches(id uuid pk, name text, filename text, uploaded_by uuid references profiles, total_rows int,
  imported_count int, merged_count int, skipped_duplicate int, skipped_invalid int, skipped_suppressed int,
  default_source text, default_assignee uuid null, field_mapping jsonb, status text check (status in ('processing','completed','failed','deleted')),
  error text, created_at timestamptz default now(), completed_at timestamptz);
suppression_list(id uuid pk, type text check (type in ('email','domain','phone')), value text not null,
  channel outreach_channel null,            -- null = all channels
  reason text check (reason in ('unsubscribed','bounced','complained','do_not_contact','manual','existing_client','competitor')),
  source text, lead_id uuid null references leads on delete set null, added_by uuid null references profiles,
  created_at timestamptz default now());
CREATE UNIQUE INDEX suppression_uidx ON suppression_list(type, value, coalesce(channel::text,'*'));
```
Add FK `leads.import_batch_id -> import_batches(id) on delete set null`. RLS: import_batches and suppression_list select/insert/update/delete for admin+manager; members no direct access (server checks suppression with the service client). Values are stored normalized (lowercase email/domain, E.164 phone).

### 6.2 Normalization library `src/lib/leads/normalize.ts` (pure, unit-testable)
`normalizeEmail`, `normalizeDomain` (strip protocol, `www.`, path, port; lowercase; for email-derived domains skip free providers), `normalizePhone(value, defaultCountry)` -> E.164 or null via `libphonenumber-js`, `normalizeLinkedIn`, `normalizeInstagram`, `splitName`. Add dependency `libphonenumber-js` and `papaparse` (+ `@types/papaparse`) if missing. Env/setting `DEFAULT_PHONE_COUNTRY` (default `US`).

### 6.3 Scoring `src/lib/leads/scoring.ts` + `src/constants/scoring.ts`
Pure function `scoreLead(lead, contacts?) -> { score: number (0-100, clamped), tier: 'hot'|'warm'|'cold', breakdown: {rule, points}[] }`. All weights live in the constants file so I can tune them without touching logic. Initial rules:
- ICP industry match +15 (list in constants), company size fit +10, target country +10
- Decision-maker title (founder, owner, ceo, cto, coo, head of, director, vp) +15; manager-level +8
- Valid business email +10 (free provider -10), has phone +5, has LinkedIn +5, has domain +5
- Source: website_form +25, cal_booking +40, referral +20
- Replied +30, booked +40, bounced -50
- Missing company -10
Tiers: hot >= 70, warm 40-69, cold < 40. `OUTREACH_QUALIFY_THRESHOLD = 40`.
Server helper `rescoreLead(leadId)` (service client) writes `outreach_score, score_breakdown, score_updated_at`, sets `enrichment_stage='done'`, and promotes `raw -> enriched` always and `enriched -> qualified` when score >= threshold (logs `score_updated` / `outreach_status_changed`). Re-score triggers: import, intake, key field edits (title, industry, country, email, phone, source), reply logged. Admin-only "Re-score all prospects" bulk action (chunked, 500 per call). Also set `priority` hot/warm/cold from tier **only on creation by import**, never overriding manual priority later.

### 6.4 Import wizard `/leads/import` (admin + manager only; proxy + `requireRole`)
1. **Upload**: drag/drop CSV, max 5 MB / 5,000 rows, parse client-side with PapaParse, show first 5 rows.
2. **Map columns**: auto-guess by header name (company, name/contact, first/last name, email, phone, website, linkedin, instagram, title, country, industry, size, notes, tags, source). Dropdown per column including "Ignore". Required mapping: at least one of email, linkedin_url, or phone, plus company or name. Choose: import name (default "<filename> <date>"), default source, assign to (none / specific member / round-robin among selected members), duplicate handling for domain matches: `Skip` or `Add as contact to existing lead` (default).
3. **Preview/validate** (server dry-run, no writes): counts for New, Duplicate of existing (by email, then phone), Duplicate within file, Domain match, Invalid (no valid email/phone/linkedin), Suppressed, Existing client (matches a `won` lead or `client_accounts` email/domain: treated as suppressed with reason `existing_client`). Downloadable CSV of rejected rows with reasons.
4. **Import**: client sends rows in chunks of 500 to `POST /api/leads/import` (`requireRole(['admin','manager'])`, zod-validated, importing into a `processing` batch); server normalizes, dedupes, inserts leads (`outreach_status='raw'`, `created_via='import'`, `source=default_source`, `created_by=uploader`, `import_batch_id`), creates `lead_contacts` for merges, runs scoring, updates batch counters. Show a progress bar and final summary; notify the uploader (`import_completed`). Failures mark batch `failed` with `error` and are resumable (re-sending a chunk must not duplicate rows: dedupe protects).
5. **Import history** `/leads/import/history`: table of batches with counts, uploader, date, "View prospects" (filters Prospects by batch), and admin-only "Delete batch" (deletes leads from that batch still in `raw`/`enriched`, never ones that were promoted or touched; confirm modal shows exact number).

### 6.5 Prospects view (admin/manager)
Server-paginated table (50/page): checkbox, company, contact, title, email, country, source, batch, score badge (tier color + breakdown tooltip), outreach_status, assignee, created. Filters: batch, status (raw/enriched), tier, score range, country, source, assignee, search. Bulk actions (confirm modals, act on selected or "all matching filter" with count): Assign to member, Promote to pipeline (`qualified`, creates activity), Mark dead, Add to suppression, Delete (admin only), Re-score, Export CSV (selected/filtered; admin + manager), "Add to campaign" (enabled in Phase 7). A row opens the existing lead drawer.
**CSV export** for leads (pipeline and prospects): admin+manager, columns selectable, never includes internal notes. Member: no export button, API 403.

### 6.6 Suppression management `/leads/suppression` (admin+manager)
List with filters (type, channel, reason), add single or bulk paste (one per line, auto-detects email/domain/phone), remove (confirm; admin only), CSV import of suppression values. Server utility `src/server/suppression/check.ts`: `checkSuppression({ email?, domain?, phone?, channel? })` -> `{ suppressed: boolean, reasons[] }` matching email, the email's domain, domain, phone, and rows where `channel is null OR channel = requested`. Also `addSuppression(...)`. Rules: **email unsubscribe/bounce = email channel only; "stop contacting me" (any channel) = global (`channel null`) + `leads.do_not_contact=true` + `outreach_status='do_not_contact'`**.

### 6.7 Test matrix
| Test | admin | manager | member |
|---|---|---|---|
| Import 50-row CSV with 5 dupes, 3 invalid, 2 suppressed | counts match preview | same | blocked (redirect + API 403) |
| Raw leads absent from Kanban/KPIs/calendar | yes | yes | yes |
| Score of a founder at a target industry with business email | >= 40 -> auto `qualified` | | |
| Promote prospect -> appears in pipeline | yes | yes | after assigned |
| Assign 10 prospects to Sidra | yes | yes | she sees only after promotion |
| Delete batch (only unpromoted) | yes | no | no |
| Suppression add/remove; importing a suppressed email is skipped | yes | add only | no |
| Re-import the same CSV | 0 new | | |
| Export CSV | yes | yes | no |

---

## PHASE 7: OUTREACH LEDGER + SEQUENCER V1 + TODAY QUEUE

**Sequencer v1 is manual.** No email sending, no Gmail, no cron. The CRM drafts, schedules, tracks and enforces rules; a human sends the message on the channel and logs the result.

### 7.1 Tables (migration `..._p7_outreach.sql`)
```sql
campaigns(id uuid pk, name text not null, description text, status text check (status in ('draft','active','paused','archived')) default 'draft',
  created_by uuid references profiles, created_at, updated_at);
campaign_steps(id uuid pk, campaign_id uuid references campaigns on delete cascade, position int not null,
  channel outreach_channel not null, delay_days int not null default 0 check (delay_days between 0 and 60),
  subject_template text, body_template text not null, unique(campaign_id, position));
enrollments(id uuid pk, campaign_id uuid references campaigns, lead_id uuid references leads on delete cascade,
  contact_id uuid null references lead_contacts, assigned_to uuid references profiles,
  status text check (status in ('active','paused','completed','replied','stopped')) default 'active',
  current_step int not null default 1, next_run_at timestamptz, stop_reason text,
  enrolled_by uuid references profiles, enrolled_at timestamptz default now(), completed_at timestamptz);
CREATE UNIQUE INDEX enrollment_active_uidx ON enrollments(campaign_id, lead_id) WHERE status in ('active','paused');
outreach_touches(id uuid pk, lead_id uuid not null references leads on delete cascade, contact_id uuid null references lead_contacts,
  channel outreach_channel not null, direction touch_direction not null default 'outbound',
  message_subject text, message_body text,           -- snapshot at send time, never re-derived from a template
  sent_by uuid references profiles, sent_at timestamptz not null default now(),
  status touch_status not null default 'done', outcome touch_outcome null,
  enrollment_id uuid null references enrollments on delete set null, step_id uuid null references campaign_steps on delete set null,
  external_url text, notes text, screenshot_path text null, created_at timestamptz default now());
outreach_settings(id int primary key default 1 check (id=1), daily_caps jsonb, warmup_enabled bool default true, warmup_start date, updated_by uuid, updated_at);
```
Indexes: `outreach_touches(lead_id, sent_at desc)`, `(sent_by, sent_at)`, `(channel, sent_at)`, `enrollments(assigned_to, status, next_run_at)`.
**RLS**: touches/enrollments select+insert+update via `can_access_lead(lead_id)` (members only their leads); touch delete: admin only; campaigns/campaign_steps: admin+manager write, all staff read, members read only campaigns they are enrolled in (or none; simplest: no member access, the queue gets data through server functions). `outreach_settings`: admin write, staff read.
Default caps JSON: email 20, linkedin_connect 20, linkedin_dm 30, instagram_dm 20, facebook_dm 20, whatsapp 20, sms 20, call 30, linkedin_comment 30, instagram_comment 30, other 50 (per user per day). Warm-up ramp for `email`: week 1 = 10, week 2 = 20, week 3+ = 40 (cap = min(configured cap, ramp)).

### 7.2 Denormalized lead stats (DB trigger, not app code)
Function `refresh_lead_touch_stats(p_lead_id)` (SECURITY DEFINER) recomputes: `last_touch_at` (max `sent_at` of status `done`), `last_touch_channel`, `touch_count` (count of outbound `done`), `channels_touched` (distinct channels of `done`), `last_inbound_at`, `next_touch_at` (min `next_run_at` of that lead's active enrollments). AFTER INSERT/UPDATE/DELETE triggers on `outreach_touches` and `enrollments` call it. Also update `outreach_status`: stays as set by app logic (do not overwrite in the trigger).

### 7.3 Template engine `src/lib/outreach/templates.ts`
`renderTemplate(template, ctx)` with variables: `{{first_name}} {{last_name}} {{full_name}} {{company}} {{job_title}} {{domain}} {{industry}} {{country}} {{sender_first_name}} {{sender_name}}`. Fallbacks syntax `{{first_name|there}}`. Returns `{ text, missing: string[] }`. Unknown variables or empty required ones are reported in `missing`; the UI highlights them and blocks "Done" until edited or replaced.

### 7.4 Server module `src/server/outreach/`
- `campaigns.ts`: CRUD with steps (replace-all steps in one function), status changes. Cannot delete a campaign with enrollments (archive instead). Editing steps of an active campaign only affects steps not yet reached.
- `enroll.ts`: `enrollLeads({ campaignId, leadIds, assignedTo, contactId? })`:
  - Skips (and reports counts for): suppressed/`do_not_contact` leads (per step channels via `checkSuppression`), already actively enrolled, leads with `outreach_status in ('replied','booked','do_not_contact','dead')`, hidden leads outside admin/manager scope.
  - Sets `outreach_status='in_sequence'`, `assigned_to` on the lead if empty, `next_run_at` for step 1 = now + `delay_days` **staggered** so that no assignee gets more than their per-channel daily cap of new first steps per day (spread across following days, skipping weekends).
  - Writes activity "Enrolled in <campaign>", notifies assignee (`enrollment_assigned`).
- `queue.ts`: `getTodayQueue({ userId?, endOfDayIso, channel?, campaignId? })`. Members: forced to own. Admin/manager: all or filter by user. Returns enrollments with `next_run_at <= endOfDayIso` and status `active`, joined with lead, contact, step, campaign, rendered message (`renderTemplate`), `missing` vars, suppression result, **cross-channel warning** (another channel with a `done` touch in the last 48 h: show channel + time), and today's per-channel counts vs caps. Overdue items sort first.
- `touches.ts`:
  - `logTouch(input)`: ad-hoc or from a queue card. Defaults: `sent_by=me`, `sent_at=now`, status done.
  - `completeQueueItem({ enrollmentId, action, editedBody?, editedSubject?, notes?, outcome? })` with actions below.
  - `logReply(...)`.
  - `updateTouch` (creator or admin/manager), `deleteTouch` (admin only, confirm).
  - `uploadTouchScreenshot`: reuse the Phase 1 signed upload pattern, stored in `lead-attachments` at `outreach/{lead_id}/...`, saved to `screenshot_path`; max 10 MB images (png/jpg/webp).
- Queue actions (each one in a single server function, atomic as far as possible, writes activity and notifications):
  1. **Done (sent)**: insert touch (status done, snapshot of the final edited subject/body), advance `current_step+1`, set `next_run_at = now + next.delay_days` (skip weekends), or `completed` if last step. Hard checks before saving: not suppressed, no `missing` variables, channel cap not exceeded (cap is **soft for admin/manager with a confirm override, hard for members**).
  2. **Replied**: insert inbound touch (outcome `replied`, or `positive`/`not_interested`/`wrong_person` chosen), enrollment `replied`, **pause every other active enrollment for that lead**, lead `outreach_status='replied'`, `last_inbound_at`, rescore, advance stage from the first stage to the existing "contacted/in conversation" stage if one exists (discover; else leave), notify assignee + admins (`lead_replied`).
  3. **Skipped**: touch status `skipped`, advance like Done but no cap consumption.
  4. **Bounced**: touch outcome `bounced`, add **email-channel** suppression (reason bounced), stop that enrollment, continue other-channel steps only if the next step is a different channel; notify.
  5. **Unsubscribed**: add email-channel suppression (reason unsubscribed), stop enrollments that still have email steps remaining (non-email steps continue).
  6. **Do not contact** ("stop contacting me" on any channel): global suppression (`channel null`) for the lead's email/domain-contact/phone, `leads.do_not_contact=true`, `outreach_status='do_not_contact'`, stop and mark all enrollments `stopped` (`stop_reason='do_not_contact'`).
  7. **Booked**: touch outcome `booked`, `outreach_status='booked'`, stop enrollments (`stop_reason='booked'`).
- All mutating functions use `requireSession()` and verify access via `can_access_lead` semantics in code (members: only own leads/enrollments; admin/manager: all).

### 7.5 UI

**Navigation** (update `src/constants/nav.ts`, `routes.ts`, proxy rules): sidebar item **Outreach** (all roles) -> `/outreach` (Today queue). Sub-links: `Campaigns` (admin+manager), `Prospects` (inside Leads), `Suppression` (admin+manager). Add a count badge on the Outreach nav item = tasks due today for the viewer.

**`/outreach` Today queue**
- Header: date, per-channel progress meters ("Email 12/20", "LinkedIn DMs 5/30", from caps + warm-up), filters (channel, campaign, assignee for admin/manager), "Overdue" section first.
- Card per item: lead company + contact name + score badge, campaign + "Step 2 of 4", channel badge with icon, due date, **rendered message in an editable textarea (and subject input for email)**, missing-variable highlights, buttons: **Copy subject**, **Copy message**, **Open** (`mailto:` link prefilled for email; lead LinkedIn/Instagram profile URL; `tel:` for calls), then outcome buttons **Done**, **Replied**, **Skipped**, **Bounced**, **Unsubscribed**, and an overflow menu with **Do not contact**, **Booked**, **Snooze 1 day / 3 days** (shifts `next_run_at`). Warnings: orange banner for 48 h cross-channel touch, red banner + disabled actions for suppressed/DNC, cap meter at 100%.
- Keyboard-friendly, optimistic updates with rollback on error, empty state ("Queue is clear").
- Done on a card takes exactly one click when nothing needs editing.

**Lead drawer: new "Outreach" tab** (separate from the existing "Conversation" tab, which remains for internal notes):
- Top: **channel matrix** chips for all 11 channels showing touch count + last touched ("3 · 2d ago"), muted when 0. Click = filter the timeline.
- Active enrollments strip (campaign, step x of y, next due, Pause/Resume/Stop buttons for admin/manager and assigned member).
- **Timeline** newest first: channel icon, direction arrow (out/in), sender avatar+name, timestamp, subject, body (collapsed to 3 lines, expand), outcome badge, screenshot thumbnail (signed URL, click to open), external link, notes. Edit/delete per permissions.
- **Log touch** button (primary): slide-over form with channel (defaults to the current user's last used), direction, subject (email only), message text (paste), outcome, sent time (defaults now, editable), external URL, notes, optional screenshot dropzone. Must be fast: only channel + message are required. **Log reply** is a preset of the same form with direction inbound and the side effects of the Replied action.
- Same quick "Log touch" icon button on list rows and on the drawer header.
- "Add to campaign" button (admin/manager).

**`/outreach/campaigns`** (admin+manager): list with status, steps count, enrolled / active / replied / booked counts, reply rate; create/edit page with a **step builder** (add, reorder via up/down buttons (drag optional), remove, channel select, delay days, subject/body template textareas with a variable-insert chip bar and a live preview using a sample lead picker), Activate/Pause/Archive. Campaign detail page: enrollments table with status filters and actions. Prospects/Leads bulk "Add to campaign" modal: pick campaign, assignee (member or round-robin), shows pre-flight counts (will enroll / skipped suppressed / skipped already enrolled / skipped status) before confirming.

**Settings -> Outreach tab (admin)**: edit daily caps per channel, warm-up toggle + start date. Nothing else.

**Reports hooks** (consumed in Phase 8): none to build here, but keep the tables queryable.

### 7.6 Notifications used
`enrollment_assigned`, `lead_replied` (assignee + admins/managers), reuse of Phase 2 helpers.

### 7.7 Test matrix
| Test | admin | manager | member |
|---|---|---|---|
| Create campaign (3 steps: email d0, LinkedIn DM d2, email d5) | yes | yes | no (route blocked) |
| Enroll 10 prospects to Sidra; first steps staggered within cap | yes | yes | n/a |
| Sidra's Today queue shows only hers; cannot see others (API check) | n/a | sees all | own only |
| Copy message, Done -> touch saved with exact edited text; next step scheduled with delay | yes | yes | yes |
| Replied on LinkedIn pauses the email enrollment of same lead | yes | yes | yes |
| Cross-channel 48 h warning appears | yes | yes | yes |
| Bounced adds email suppression; other channel steps continue | yes | yes | yes |
| Unsubscribed email: no more email steps; LinkedIn continues | yes | yes | yes |
| "Do not contact" blocks every channel and re-enroll attempts | yes | yes | yes |
| Missing `{{first_name}}` blocks Done until fixed | yes | yes | yes |
| Cap reached: member blocked, manager can override with confirm | | override | blocked |
| Manual Log touch with screenshot; signed URL shows | yes | yes | own leads |
| Touch delete | yes | no | no |
| Lead stats (touch_count, channels_touched, last_touch_at) correct after edits/deletes | yes | | |

---

## PHASE 8: DASHBOARD AND REPORTS WITH REAL DATA

### 8.1 Dashboard (`/dashboard`, all roles, role-scoped)
All numbers via server aggregate queries (count/head, grouped), never by loading full tables. All lead counts exclude `raw`/`enriched`.
- KPI row: Open leads, New leads this week, Hot leads (tier hot), Replies this week, Meetings booked (next 7 days), Tasks due today, Overdue tasks, Active projects (admin/manager).
- **Outreach today** card: items due, done today by channel vs caps, replies this week. Button -> `/outreach`.
- Recent leads (last 8 visible), Recent activity feed (last 15 from `lead_activity`, scoped), Tasks due today list, Upcoming bookings (next 7 days, admin/manager all, member own).
- Member sees only their own numbers. Managers see all except admin-only financial items.

### 8.2 Reports (`/reports`, admin only; keep route gate)
Date range picker (presets: 7d, 30d, 90d, custom), compare-to-previous toggle optional. SQL functions for aggregates (`SECURITY INVOKER`, each begins with an admin check via `is_admin()`), e.g. `report_funnel`, `report_leads_by_source`, `report_touches_by_channel_day`, `report_reply_rate_by_channel`, `report_first_reply_channel`, `report_touches_before_reply`, `report_campaign_performance`, `report_member_activity`, `report_import_batch_yield`, `report_bookings_by_week`. Put them in a migration `..._p8_reports.sql`.
Sections:
1. Pipeline: funnel by stage, conversion rate (won / total), average days to win, leads by source (bar), won vs lost.
2. Outreach: touches per day by channel (stacked line/bar), **reply rate by channel** (replies / outbound done), **first-reply channel** distribution, **average touches before first reply**, positive reply rate.
3. Campaigns: table (enrolled, active, completed, sent, replies, reply %, booked) and step-level drop-off.
4. Team: per member touches, replies, bookings, tasks completed (leaderboard).
5. Imports: per batch raw -> qualified -> replied -> booked yield.
6. Bookings per week, show rate (completed / booked).
Every table has "Export CSV" (admin). Charts: use `recharts` if already installed, otherwise add it; theme colors from CSS variables. Loading skeletons, empty states, tooltips, and a note under each metric defining it.

### 8.3 Test matrix
Seed test data (document a seed SQL, clearly marked for dev only). Member sees dashboard numbers only for own leads; manager sees all dashboard widgets but `/reports` redirects; admin charts match manual counts from the Prospects/Outreach pages for the same date range.

---

## OUT OF SCOPE (do NOT build now)
- Gmail/Workspace integration, auto-sending, reply or bounce detection (Sequencer v2).
- Client Portal.
- Email notifications to team members.
- Third-party enrichment APIs.
- Cron jobs or background workers.
- Playwright E2E (end of project).

## COMPLIANCE NOTE (surface in the Campaign create UI as a one-line helper text, not a blocker)
Cold email/outreach to Canada (CASL) and Australia (Spam Act) generally needs consent or a qualifying exemption; always include a working opt-out path. The suppression list and "Unsubscribed / Do not contact" actions exist for this.

---

When I say **"Start Phase N"**, begin with schema discovery (Phase 1 of the work: section 0.4), post your findings and a short file plan, then implement without waiting unless something is genuinely ambiguous or contradicts the existing code.
