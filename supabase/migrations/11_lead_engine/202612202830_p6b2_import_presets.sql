-- Phase 6B.2: saved import presets for admin and manager.

CREATE TABLE IF NOT EXISTS import_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  default_source text,
  default_segment text,
  transform text,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE import_presets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "import_presets_staff_all" ON import_presets;
CREATE POLICY "import_presets_staff_all" ON import_presets
  FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());
