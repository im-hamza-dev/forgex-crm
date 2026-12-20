-- Phase 6B.1: per-lead segment, signal, and verification columns.

ALTER TABLE leads ADD COLUMN IF NOT EXISTS segment lead_segment NOT NULL DEFAULT 'other';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS sub_niche text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS meta_ads_active boolean;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS meta_ads_count int;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS meta_ads_last_seen date;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS meta_page_id text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS meta_page_url text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS ad_library_url text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS ad_copy_sample text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS landing_page_url text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS landing_page_type landing_page_type;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS has_booking_tool boolean;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS google_place_id text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS google_rating numeric(2,1);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS google_reviews_count int;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS funding_stage funding_stage;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS funding_amount_usd bigint;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS funding_date date;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS accelerator text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS accelerator_batch text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS investors text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS facebook_url text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_status email_status NOT NULL DEFAULT 'unverified';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_verifier text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS source_signal text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS signal_payload jsonb;

ALTER TABLE lead_contacts ADD COLUMN IF NOT EXISTS email_status email_status NOT NULL DEFAULT 'unverified';
ALTER TABLE lead_contacts ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE INDEX IF NOT EXISTS leads_segment_outreach_idx ON leads (segment, outreach_status);
CREATE INDEX IF NOT EXISTS leads_email_status_idx ON leads (email_status);
CREATE INDEX IF NOT EXISTS leads_meta_page_id_idx ON leads (meta_page_id);
CREATE INDEX IF NOT EXISTS leads_google_place_id_idx ON leads (google_place_id);
CREATE INDEX IF NOT EXISTS leads_funding_date_idx ON leads (funding_date DESC);

UPDATE leads SET segment = 'other' WHERE segment IS NULL;
