-- Phase 4: outreach columns, relaxed NOT NULL, backfill, indexes.
-- Duplicate diagnostic (run first):
-- SELECT email_normalized, count(*) FROM leads
-- WHERE email_normalized IS NOT NULL
-- GROUP BY email_normalized HAVING count(*) > 1;

CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE leads ADD COLUMN IF NOT EXISTS outreach_status outreach_status NOT NULL DEFAULT 'qualified';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS enrichment_stage enrichment_stage NOT NULL DEFAULT 'none';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS outreach_score int NOT NULL DEFAULT 0;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS score_breakdown jsonb;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS score_updated_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_normalized text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS phone_e164 text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS domain text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS instagram_handle text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS industry text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS company_size text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS job_title text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS created_via text NOT NULL DEFAULT 'manual';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS import_batch_id uuid;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS utm_source text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS utm_medium text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS utm_campaign text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS utm_term text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS utm_content text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS referrer text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS landing_page text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_marketing boolean;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_source text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS do_not_contact boolean NOT NULL DEFAULT false;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS do_not_contact_reason text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS last_touch_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS last_touch_channel outreach_channel;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS touch_count int NOT NULL DEFAULT 0;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS channels_touched outreach_channel[] NOT NULL DEFAULT '{}';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS next_touch_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS last_inbound_at timestamptz;

DO $$ BEGIN
  ALTER TABLE leads ADD CONSTRAINT leads_outreach_score_check
    CHECK (outreach_score BETWEEN 0 AND 100);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE leads ADD CONSTRAINT leads_created_via_check
    CHECK (created_via IN ('manual','import','intake_form','cal_booking','api'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE leads ALTER COLUMN contact_name DROP NOT NULL;
ALTER TABLE leads ALTER COLUMN created_by DROP NOT NULL;

UPDATE leads
SET outreach_status = 'qualified'
WHERE outreach_status IS NULL;

UPDATE leads
SET email_normalized = lower(trim(email))
WHERE email_normalized IS NULL AND email IS NOT NULL AND trim(email) <> '';

UPDATE leads
SET domain = lower(regexp_replace(split_part(email_normalized, '@', 2), '^www\.', ''))
WHERE domain IS NULL
  AND email_normalized LIKE '%@%'
  AND split_part(email_normalized, '@', 2) NOT IN (
    'gmail.com','yahoo.com','outlook.com','hotmail.com','icloud.com',
    'proton.me','protonmail.com','aol.com','live.com','msn.com'
  );

CREATE INDEX IF NOT EXISTS leads_outreach_status_idx ON leads (outreach_status);
CREATE INDEX IF NOT EXISTS leads_assigned_outreach_idx ON leads (assigned_to, outreach_status);
CREATE INDEX IF NOT EXISTS leads_outreach_score_idx ON leads (outreach_score DESC);
CREATE INDEX IF NOT EXISTS leads_import_batch_id_idx ON leads (import_batch_id);
CREATE INDEX IF NOT EXISTS leads_email_normalized_idx ON leads (email_normalized);
CREATE INDEX IF NOT EXISTS leads_phone_e164_idx ON leads (phone_e164);
CREATE INDEX IF NOT EXISTS leads_domain_idx ON leads (domain);
CREATE INDEX IF NOT EXISTS leads_company_trgm_idx ON leads USING gin (company gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_contact_name_trgm_idx ON leads USING gin (contact_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_email_trgm_idx ON leads USING gin (email gin_trgm_ops);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM leads
    WHERE email_normalized IS NOT NULL
    GROUP BY email_normalized
    HAVING count(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS leads_email_normalized_uidx
      ON leads (email_normalized)
      WHERE email_normalized IS NOT NULL;
  END IF;
END $$;
