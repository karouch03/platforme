-- ============================================================================
-- MIGRATION 012 : Bucket Storage dédié aux images des produits (product-images)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  TRUE,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public             = EXCLUDED.public,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Lecture publique des images produits
DROP POLICY IF EXISTS "product_images_public_read" ON storage.objects;
CREATE POLICY "product_images_public_read" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'product-images');

-- Upload réservé aux owner / manager dans le dossier {store_id}/...
DROP POLICY IF EXISTS "product_images_member_insert" ON storage.objects;
CREATE POLICY "product_images_member_insert" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'manager')
    )
  );

-- Mise à jour réservée aux owner / manager dans le dossier {store_id}/...
DROP POLICY IF EXISTS "product_images_member_update" ON storage.objects;
CREATE POLICY "product_images_member_update" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'manager')
    )
  );

-- Suppression réservée aux owner / manager dans le dossier {store_id}/...
DROP POLICY IF EXISTS "product_images_member_delete" ON storage.objects;
CREATE POLICY "product_images_member_delete" ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'manager')
    )
  );
