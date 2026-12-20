-- Phase 5: public intake, bookings, and rate limits.

CREATE TABLE IF NOT EXISTS intake_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_hash text,
  user_agent text,
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received','lead_created','lead_matched','rejected','spam')),
  reject_reason text,
  lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  calcom_uid text UNIQUE NOT NULL,
  calcom_booking_id bigint,
  title text,
  start_at timestamptz NOT NULL,
  end_at timestamptz,
  timezone text,
  attendee_name text,
  attendee_email text,
  location text,
  meeting_url text,
  status text NOT NULL DEFAULT 'booked'
    CHECK (status IN ('booked','rescheduled','cancelled','completed','no_show')),
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count int NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX IF NOT EXISTS bookings_start_at_idx ON bookings (start_at);
CREATE INDEX IF NOT EXISTS bookings_lead_id_idx ON bookings (lead_id);
CREATE INDEX IF NOT EXISTS intake_submissions_created_at_idx ON intake_submissions (created_at DESC);

ALTER TABLE intake_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "intake_submissions_admin_select" ON intake_submissions;
CREATE POLICY "intake_submissions_admin_select" ON intake_submissions
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "bookings_select" ON bookings;
CREATE POLICY "bookings_select" ON bookings
  FOR SELECT TO authenticated
  USING (lead_id IS NOT NULL AND public.can_access_lead(lead_id));
