-- Phase 4: add only missing engine source values.

ALTER TYPE public.lead_source ADD VALUE IF NOT EXISTS 'cal_booking';
ALTER TYPE public.lead_source ADD VALUE IF NOT EXISTS 'csv_import';
ALTER TYPE public.lead_source ADD VALUE IF NOT EXISTS 'cold_email';
