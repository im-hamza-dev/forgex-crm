-- Phase 6B.7: AI first-line columns on leads.

ALTER TABLE leads ADD COLUMN IF NOT EXISTS custom_line text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS custom_line_status text NOT NULL DEFAULT 'empty';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS custom_line_updated_by uuid REFERENCES profiles(id);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS custom_line_updated_at timestamptz;

DO $$ BEGIN
  ALTER TABLE leads
    ADD CONSTRAINT leads_custom_line_status_check
    CHECK (custom_line_status IN ('empty','draft','approved'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
