-- Phase 4: outreach enums. Run this file before the columns migration.

DO $$ BEGIN
  CREATE TYPE outreach_status AS ENUM (
    'raw','enriched','qualified','in_sequence','replied','booked','nurture','dead','do_not_contact'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE enrichment_stage AS ENUM ('none','pending','done','failed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE outreach_channel AS ENUM (
    'email','linkedin_connect','linkedin_dm','linkedin_comment',
    'instagram_dm','instagram_comment','facebook_dm','whatsapp','sms','call','other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE touch_direction AS ENUM ('outbound','inbound');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE touch_status AS ENUM ('scheduled','done','skipped','failed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE touch_outcome AS ENUM (
    'no_answer','voicemail','replied','positive','not_interested',
    'wrong_person','bounced','booked','unsubscribed'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
