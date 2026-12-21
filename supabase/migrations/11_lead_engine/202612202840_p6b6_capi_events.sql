-- Phase 6B.6: Meta Conversions API event log.

CREATE TABLE IF NOT EXISTS capi_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  intake_submission_id uuid REFERENCES intake_submissions(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
  event_name text NOT NULL,
  event_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent','failed','skipped')),
  http_status int,
  response jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS capi_events_created_at_idx ON capi_events (created_at DESC);

ALTER TABLE capi_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "capi_events_admin_select" ON capi_events;
CREATE POLICY "capi_events_admin_select" ON capi_events
  FOR SELECT TO authenticated
  USING (public.is_admin());
