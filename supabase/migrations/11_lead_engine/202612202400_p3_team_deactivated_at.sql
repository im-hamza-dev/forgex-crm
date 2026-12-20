-- Phase 3: optional deactivation timestamp. is_active already exists.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;
