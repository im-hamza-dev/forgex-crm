-- Phase 6: import batches, suppression list, and lead import FK.

CREATE TABLE IF NOT EXISTS import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  filename text,
  uploaded_by uuid REFERENCES profiles(id),
  total_rows int NOT NULL DEFAULT 0,
  imported_count int NOT NULL DEFAULT 0,
  merged_count int NOT NULL DEFAULT 0,
  skipped_duplicate int NOT NULL DEFAULT 0,
  skipped_invalid int NOT NULL DEFAULT 0,
  skipped_suppressed int NOT NULL DEFAULT 0,
  default_source text,
  default_assignee uuid REFERENCES profiles(id),
  field_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing','completed','failed','deleted')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS suppression_list (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('email','domain','phone')),
  value text NOT NULL,
  channel outreach_channel,
  reason text NOT NULL CHECK (reason IN (
    'unsubscribed','bounced','complained','do_not_contact','manual','existing_client','competitor'
  )),
  source text,
  lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  added_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS suppression_uidx
  ON suppression_list (type, value, (coalesce(channel::text, '*')));

CREATE INDEX IF NOT EXISTS import_batches_created_at_idx
  ON import_batches (created_at DESC);
CREATE INDEX IF NOT EXISTS suppression_list_value_idx
  ON suppression_list (type, value);

DO $$ BEGIN
  ALTER TABLE leads
    ADD CONSTRAINT leads_import_batch_id_fkey
    FOREIGN KEY (import_batch_id) REFERENCES import_batches(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppression_list ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "import_batches_staff_all" ON import_batches;
CREATE POLICY "import_batches_staff_all" ON import_batches
  FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "suppression_list_staff_all" ON suppression_list;
CREATE POLICY "suppression_list_staff_all" ON suppression_list
  FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());
