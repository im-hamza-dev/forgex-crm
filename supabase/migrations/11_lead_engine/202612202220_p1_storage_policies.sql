-- Phase 1: private buckets and role-aware storage policies.
-- If UPDATE storage.buckets fails, toggle public off in the dashboard.

UPDATE storage.buckets
SET public = false
WHERE id IN ('lead-attachments', 'project-files', 'client-documents');

DROP POLICY IF EXISTS "authenticated users can upload lead attachments" ON storage.objects;
DROP POLICY IF EXISTS "authenticated users can read lead attachments" ON storage.objects;
DROP POLICY IF EXISTS "users can delete own lead attachments" ON storage.objects;
DROP POLICY IF EXISTS "project files upload" ON storage.objects;
DROP POLICY IF EXISTS "project files read" ON storage.objects;
DROP POLICY IF EXISTS "project files delete" ON storage.objects;
DROP POLICY IF EXISTS "blog cover upload" ON storage.objects;
DROP POLICY IF EXISTS "blog cover read" ON storage.objects;
DROP POLICY IF EXISTS "blog cover delete" ON storage.objects;
DROP POLICY IF EXISTS "lead_attachments_select" ON storage.objects;
DROP POLICY IF EXISTS "lead_attachments_insert" ON storage.objects;
DROP POLICY IF EXISTS "lead_attachments_update" ON storage.objects;
DROP POLICY IF EXISTS "lead_attachments_delete" ON storage.objects;
DROP POLICY IF EXISTS "project_files_select" ON storage.objects;
DROP POLICY IF EXISTS "project_files_insert" ON storage.objects;
DROP POLICY IF EXISTS "project_files_update" ON storage.objects;
DROP POLICY IF EXISTS "project_files_delete" ON storage.objects;
DROP POLICY IF EXISTS "client_documents_select" ON storage.objects;
DROP POLICY IF EXISTS "client_documents_insert" ON storage.objects;
DROP POLICY IF EXISTS "client_documents_update" ON storage.objects;
DROP POLICY IF EXISTS "client_documents_delete" ON storage.objects;
DROP POLICY IF EXISTS "blog_covers_select" ON storage.objects;
DROP POLICY IF EXISTS "blog_covers_insert" ON storage.objects;
DROP POLICY IF EXISTS "blog_covers_update" ON storage.objects;
DROP POLICY IF EXISTS "blog_covers_delete" ON storage.objects;

CREATE POLICY "lead_attachments_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'lead-attachments'
  AND public.can_access_lead(
    CASE
      WHEN (storage.foldername(name))[1] = 'outreach'
        THEN public.safe_uuid((storage.foldername(name))[2])
      ELSE public.safe_uuid((storage.foldername(name))[1])
    END
  )
);

CREATE POLICY "lead_attachments_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'lead-attachments'
  AND public.can_access_lead(
    CASE
      WHEN (storage.foldername(name))[1] = 'outreach'
        THEN public.safe_uuid((storage.foldername(name))[2])
      ELSE public.safe_uuid((storage.foldername(name))[1])
    END
  )
);

CREATE POLICY "lead_attachments_update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'lead-attachments'
  AND public.can_access_lead(
    CASE
      WHEN (storage.foldername(name))[1] = 'outreach'
        THEN public.safe_uuid((storage.foldername(name))[2])
      ELSE public.safe_uuid((storage.foldername(name))[1])
    END
  )
);

CREATE POLICY "lead_attachments_delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'lead-attachments'
  AND (
    public.is_admin()
    OR (
      EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = auth.uid() AND p.role = 'manager'
      )
      AND owner = auth.uid()
    )
  )
);

CREATE POLICY "project_files_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'project-files'
  AND public.can_access_project(public.safe_uuid((storage.foldername(name))[1]))
);

CREATE POLICY "project_files_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'project-files'
  AND public.is_staff()
  AND public.can_access_project(public.safe_uuid((storage.foldername(name))[1]))
);

CREATE POLICY "project_files_update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'project-files'
  AND public.is_staff()
);

CREATE POLICY "project_files_delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'project-files'
  AND public.is_admin()
);

CREATE POLICY "client_documents_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'client-documents'
  AND public.is_staff()
);

CREATE POLICY "client_documents_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'client-documents'
  AND public.is_admin()
);

CREATE POLICY "client_documents_update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'client-documents'
  AND public.is_admin()
);

CREATE POLICY "client_documents_delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'client-documents'
  AND public.is_admin()
);

CREATE POLICY "blog_covers_select"
ON storage.objects FOR SELECT
USING (bucket_id = 'blog-covers');

CREATE POLICY "blog_covers_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'blog-covers' AND public.is_staff());

CREATE POLICY "blog_covers_update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'blog-covers' AND public.is_staff());

CREATE POLICY "blog_covers_delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'blog-covers' AND public.is_staff());
