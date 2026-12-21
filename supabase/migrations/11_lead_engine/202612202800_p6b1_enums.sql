-- Phase 6B.1: segment, landing, funding, and email status enums.

DO $$ BEGIN
  CREATE TYPE lead_segment AS ENUM ('saas','fitness','service','other');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE landing_page_type AS ENUM (
    'website','linktree','booking_tool','instagram','facebook','whatsapp','lead_form','none','unknown'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE funding_stage AS ENUM (
    'pre_seed','seed','accelerator','series_a','other','unknown'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE email_status AS ENUM (
    'unverified','valid','risky','catch_all','invalid','unknown'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
