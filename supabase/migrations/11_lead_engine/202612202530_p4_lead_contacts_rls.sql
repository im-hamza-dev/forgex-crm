-- Phase 4: lead_contacts and hide raw/enriched leads from members.

CREATE TABLE IF NOT EXISTS lead_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  name text,
  job_title text,
  email text,
  email_normalized text,
  phone_e164 text,
  linkedin_url text,
  is_primary boolean NOT NULL DEFAULT false,
  do_not_contact boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS lead_contacts_lead_email_uidx
  ON lead_contacts (lead_id, email_normalized)
  WHERE email_normalized IS NOT NULL;

ALTER TABLE lead_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lead_contacts_select" ON lead_contacts;
CREATE POLICY "lead_contacts_select" ON lead_contacts
  FOR SELECT TO authenticated
  USING (public.can_access_lead(lead_id));

DROP POLICY IF EXISTS "lead_contacts_insert" ON lead_contacts;
CREATE POLICY "lead_contacts_insert" ON lead_contacts
  FOR INSERT TO authenticated
  WITH CHECK (public.can_access_lead(lead_id));

DROP POLICY IF EXISTS "lead_contacts_update" ON lead_contacts;
CREATE POLICY "lead_contacts_update" ON lead_contacts
  FOR UPDATE TO authenticated
  USING (public.can_access_lead(lead_id));

DROP POLICY IF EXISTS "lead_contacts_delete" ON lead_contacts;
CREATE POLICY "lead_contacts_delete" ON lead_contacts
  FOR DELETE TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "admin_manager_read_all_leads" ON leads;
CREATE POLICY "admin_manager_read_all_leads"
  ON leads FOR SELECT TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "member_read_assigned_leads" ON leads;
CREATE POLICY "member_read_assigned_leads"
  ON leads FOR SELECT TO authenticated
  USING (
    outreach_status NOT IN ('raw', 'enriched')
    AND (assigned_to = auth.uid() OR created_by = auth.uid())
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'member' AND p.is_active = true
    )
  );
