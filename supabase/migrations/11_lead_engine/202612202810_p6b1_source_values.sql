-- Phase 6B.1: missing lead source values.

ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'google_maps';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'meta_ad_library';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'apollo';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'accelerator';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'funding_news';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'product_hunt';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'wellfound';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'offer_doc';
ALTER TYPE lead_source ADD VALUE IF NOT EXISTS 'blog_subscribe';
