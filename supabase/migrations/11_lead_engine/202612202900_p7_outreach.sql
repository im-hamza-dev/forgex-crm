-- Phase 7: campaigns, enrollments, touches, settings, and lead touch stats.

CREATE TABLE IF NOT EXISTS campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','archived')),
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS campaign_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  position int NOT NULL,
  channel outreach_channel NOT NULL,
  delay_days int NOT NULL DEFAULT 0 CHECK (delay_days BETWEEN 0 AND 60),
  subject_template text,
  body_template text NOT NULL,
  UNIQUE (campaign_id, position)
);

CREATE TABLE IF NOT EXISTS enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES lead_contacts(id),
  assigned_to uuid REFERENCES profiles(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','replied','stopped')),
  current_step int NOT NULL DEFAULT 1,
  next_run_at timestamptz,
  stop_reason text,
  enrolled_by uuid REFERENCES profiles(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS enrollment_active_uidx
  ON enrollments (campaign_id, lead_id)
  WHERE status IN ('active','paused');

CREATE TABLE IF NOT EXISTS outreach_touches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES lead_contacts(id),
  channel outreach_channel NOT NULL,
  direction touch_direction NOT NULL DEFAULT 'outbound',
  message_subject text,
  message_body text,
  sent_by uuid REFERENCES profiles(id),
  sent_at timestamptz NOT NULL DEFAULT now(),
  status touch_status NOT NULL DEFAULT 'done',
  outcome touch_outcome,
  enrollment_id uuid REFERENCES enrollments(id) ON DELETE SET NULL,
  step_id uuid REFERENCES campaign_steps(id) ON DELETE SET NULL,
  external_url text,
  notes text,
  screenshot_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS outreach_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  daily_caps jsonb NOT NULL DEFAULT '{
    "email":20,"linkedin_connect":20,"linkedin_dm":30,"instagram_dm":20,
    "facebook_dm":20,"whatsapp":20,"sms":20,"call":30,
    "linkedin_comment":30,"instagram_comment":30,"other":50
  }'::jsonb,
  warmup_enabled boolean NOT NULL DEFAULT true,
  warmup_start date,
  require_verified_email boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO outreach_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS outreach_touches_lead_sent_idx ON outreach_touches (lead_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS outreach_touches_sender_sent_idx ON outreach_touches (sent_by, sent_at);
CREATE INDEX IF NOT EXISTS outreach_touches_channel_sent_idx ON outreach_touches (channel, sent_at);
CREATE INDEX IF NOT EXISTS enrollments_assignee_status_idx ON enrollments (assigned_to, status, next_run_at);

CREATE OR REPLACE FUNCTION refresh_lead_touch_stats(p_lead_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE leads SET
    last_touch_at = (
      SELECT max(sent_at) FROM outreach_touches
      WHERE lead_id = p_lead_id AND status = 'done'
    ),
    last_touch_channel = (
      SELECT channel::text FROM outreach_touches
      WHERE lead_id = p_lead_id AND status = 'done'
      ORDER BY sent_at DESC LIMIT 1
    ),
    touch_count = (
      SELECT count(*) FROM outreach_touches
      WHERE lead_id = p_lead_id AND status = 'done' AND direction = 'outbound'
    ),
    channels_touched = (
      SELECT coalesce(array_agg(DISTINCT channel::text), '{}')
      FROM outreach_touches
      WHERE lead_id = p_lead_id AND status = 'done'
    ),
    last_inbound_at = (
      SELECT max(sent_at) FROM outreach_touches
      WHERE lead_id = p_lead_id AND direction = 'inbound'
    ),
    next_touch_at = (
      SELECT min(next_run_at) FROM enrollments
      WHERE lead_id = p_lead_id AND status = 'active'
    )
  WHERE id = p_lead_id;
END;
$$;

CREATE OR REPLACE FUNCTION trg_refresh_lead_touch_stats()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM refresh_lead_touch_stats(coalesce(NEW.lead_id, OLD.lead_id));
  RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS outreach_touches_stats ON outreach_touches;
CREATE TRIGGER outreach_touches_stats
AFTER INSERT OR UPDATE OR DELETE ON outreach_touches
FOR EACH ROW EXECUTE FUNCTION trg_refresh_lead_touch_stats();

DROP TRIGGER IF EXISTS enrollments_stats ON enrollments;
CREATE TRIGGER enrollments_stats
AFTER INSERT OR UPDATE OR DELETE ON enrollments
FOR EACH ROW EXECUTE FUNCTION trg_refresh_lead_touch_stats();

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_touches ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "campaigns_staff_read" ON campaigns;
CREATE POLICY "campaigns_staff_read" ON campaigns
  FOR SELECT TO authenticated USING (public.is_staff());
DROP POLICY IF EXISTS "campaigns_staff_write" ON campaigns;
CREATE POLICY "campaigns_staff_write" ON campaigns
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "campaign_steps_staff_all" ON campaign_steps;
CREATE POLICY "campaign_steps_staff_all" ON campaign_steps
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "enrollments_access" ON enrollments;
CREATE POLICY "enrollments_access" ON enrollments
  FOR ALL TO authenticated
  USING (public.can_access_lead(lead_id))
  WITH CHECK (public.can_access_lead(lead_id));

DROP POLICY IF EXISTS "touches_access" ON outreach_touches;
CREATE POLICY "touches_access" ON outreach_touches
  FOR SELECT TO authenticated USING (public.can_access_lead(lead_id));
DROP POLICY IF EXISTS "touches_insert" ON outreach_touches;
CREATE POLICY "touches_insert" ON outreach_touches
  FOR INSERT TO authenticated WITH CHECK (public.can_access_lead(lead_id));
DROP POLICY IF EXISTS "touches_update" ON outreach_touches;
CREATE POLICY "touches_update" ON outreach_touches
  FOR UPDATE TO authenticated USING (public.can_access_lead(lead_id));
DROP POLICY IF EXISTS "touches_delete_admin" ON outreach_touches;
CREATE POLICY "touches_delete_admin" ON outreach_touches
  FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "outreach_settings_read" ON outreach_settings;
CREATE POLICY "outreach_settings_read" ON outreach_settings
  FOR SELECT TO authenticated USING (public.is_staff());
DROP POLICY IF EXISTS "outreach_settings_admin" ON outreach_settings;
CREATE POLICY "outreach_settings_admin" ON outreach_settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
