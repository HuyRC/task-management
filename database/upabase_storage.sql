-- Run in the Supabase SQL Editor for the target project.
-- Application tables are created separately in Neon by schema_neon.sql.
BEGIN;

-- Existing buckets keep their current settings.
-- The backend manages avatar writes with the service role.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('attachments', 'attachments', false, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- Replace the attachment policies from m003 within this transaction.
DROP POLICY IF EXISTS "storage_att_insert" ON storage.objects;
DROP POLICY IF EXISTS "storage_att_select" ON storage.objects;
DROP POLICY IF EXISTS "storage_att_delete" ON storage.objects;

CREATE POLICY "storage_att_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_att_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "storage_att_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

COMMIT;
