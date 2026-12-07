-- ============================================================================
-- MIGRATION 008 : Supabase Storage Buckets & Politiques d'accès par boutique
-- ============================================================================

-- 1. Création / mise à jour des 5 buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'store-assets',
    'store-assets',
    TRUE,
    5242880, -- 5 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
  ),
  (
    'purchase-documents',
    'purchase-documents',
    FALSE,
    15728640, -- 15 MB
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'sale-receipts',
    'sale-receipts',
    FALSE,
    10485760, -- 10 MB
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'expense-receipts',
    'expense-receipts',
    FALSE,
    10485760, -- 10 MB
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'store-documents',
    'store-documents',
    FALSE,
    20971520, -- 20 MB
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE
  SET public             = EXCLUDED.public,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Politiques d'accès sur storage.objects
-- Convention de chemin : {store_id}/...

-- 2.1 store-assets (lecture publique ; écriture réservée aux managers/owners de la boutique)
DROP POLICY IF EXISTS "store_assets_public_read" ON storage.objects;
CREATE POLICY "store_assets_public_read" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'store-assets');

DROP POLICY IF EXISTS "store_assets_member_insert" ON storage.objects;
CREATE POLICY "store_assets_member_insert" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-assets'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'manager')
    )
  );

DROP POLICY IF EXISTS "store_assets_member_update" ON storage.objects;
CREATE POLICY "store_assets_member_update" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'store-assets'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'manager')
    )
  );

DROP POLICY IF EXISTS "store_assets_member_delete" ON storage.objects;
CREATE POLICY "store_assets_member_delete" ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-assets'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'manager')
    )
  );

-- 2.2 Buckets privés : purchase-documents, sale-receipts, expense-receipts, store-documents
DROP POLICY IF EXISTS "private_buckets_member_select" ON storage.objects;
CREATE POLICY "private_buckets_member_select" ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id IN ('purchase-documents', 'sale-receipts', 'expense-receipts', 'store-documents')
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.is_store_member(((storage.foldername(name))[1])::UUID)
    )
  );

DROP POLICY IF EXISTS "private_buckets_member_insert" ON storage.objects;
CREATE POLICY "private_buckets_member_insert" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('purchase-documents', 'sale-receipts', 'expense-receipts', 'store-documents')
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.is_store_member(((storage.foldername(name))[1])::UUID)
    )
  );

DROP POLICY IF EXISTS "private_buckets_member_update" ON storage.objects;
CREATE POLICY "private_buckets_member_update" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('purchase-documents', 'sale-receipts', 'expense-receipts', 'store-documents')
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'manager')
    )
  );

DROP POLICY IF EXISTS "private_buckets_member_delete" ON storage.objects;
CREATE POLICY "private_buckets_member_delete" ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('purchase-documents', 'sale-receipts', 'expense-receipts', 'store-documents')
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      public.is_super_admin()
      OR public.has_store_role(((storage.foldername(name))[1])::UUID, 'owner')
    )
  );
