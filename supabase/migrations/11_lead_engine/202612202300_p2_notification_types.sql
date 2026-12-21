-- Phase 2: add missing notification types. Enum additions must run alone.

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'lead_inbound';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'lead_replied';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'booking_created';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'booking_cancelled';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'import_completed';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'enrollment_assigned';
