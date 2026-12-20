-- Phase 1: add storage_path columns and backfill from public URLs.
-- Keep file_url for rollback. Do not make storage_path NOT NULL yet.
--
-- Dry-run (rows whose URL cannot be parsed):
-- SELECT id, file_url FROM lead_attachments
-- WHERE file_url IS NOT NULL
--   AND file_url !~ '/storage/v1/object/public/lead-attachments/';
-- SELECT id, file_url FROM project_files
-- WHERE file_url IS NOT NULL
--   AND file_url !~ '/storage/v1/object/public/project-files/';
-- SELECT id, file_url FROM client_documents
-- WHERE file_url IS NOT NULL
--   AND file_url !~ '/storage/v1/object/public/client-documents/';

ALTER TABLE lead_attachments
  ADD COLUMN IF NOT EXISTS storage_path text;

ALTER TABLE project_files
  ADD COLUMN IF NOT EXISTS storage_path text;

ALTER TABLE client_documents
  ADD COLUMN IF NOT EXISTS storage_path text;

ALTER TABLE client_document_sends
  ADD COLUMN IF NOT EXISTS snapshot_storage_path text;

ALTER TABLE client_document_sends
  ADD COLUMN IF NOT EXISTS snapshot_source_storage_path text;

UPDATE lead_attachments
SET storage_path = replace(
  substring(file_url from '/storage/v1/object/public/lead-attachments/(.*)$'),
  '%20',
  ' '
)
WHERE storage_path IS NULL
  AND file_url LIKE '%/storage/v1/object/public/lead-attachments/%';

UPDATE project_files
SET storage_path = replace(
  substring(file_url from '/storage/v1/object/public/project-files/(.*)$'),
  '%20',
  ' '
)
WHERE storage_path IS NULL
  AND file_url LIKE '%/storage/v1/object/public/project-files/%';

UPDATE client_documents
SET storage_path = replace(
  substring(file_url from '/storage/v1/object/public/client-documents/(.*)$'),
  '%20',
  ' '
)
WHERE storage_path IS NULL
  AND file_url LIKE '%/storage/v1/object/public/client-documents/%';

UPDATE client_document_sends
SET snapshot_storage_path = replace(
  substring(snapshot_file_url from '/storage/v1/object/public/client-documents/(.*)$'),
  '%20',
  ' '
)
WHERE snapshot_storage_path IS NULL
  AND snapshot_file_url LIKE '%/storage/v1/object/public/client-documents/%';

UPDATE client_document_sends
SET snapshot_source_storage_path = replace(
  substring(snapshot_source_file_url from '/storage/v1/object/public/client-documents/(.*)$'),
  '%20',
  ' '
)
WHERE snapshot_source_storage_path IS NULL
  AND snapshot_source_file_url LIKE '%/storage/v1/object/public/client-documents/%';
