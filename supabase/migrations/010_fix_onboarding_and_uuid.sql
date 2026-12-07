-- ============================================================================
-- MIGRATION 010 : Remplacement uuid_generate_v4() -> gen_random_uuid()
--                 + Mise à jour sécurisée de create_store_onboarding
-- À exécuter dans Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Mettre à jour les valeurs DEFAULT des tables déjà créées vers gen_random_uuid()
DO $$
DECLARE
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'stores',
    'subscriptions',
    'feature_flags',
    'store_members',
    'store_settings',
    'categories',
    'products',
    'stock_movements',
    'suppliers',
    'purchase_invoices',
    'purchase_invoice_lines',
    'supplier_payments',
    'supplier_payment_lines',
    'customers',
    'sales',
    'sale_lines',
    'sale_payments',
    'customer_payments',
    'expense_categories',
    'expenses',
    'documents',
    'notifications',
    'ai_sessions',
    'ai_draft_actions'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = v_table
        AND column_name = 'id'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN id SET DEFAULT gen_random_uuid()',
        v_table
      );
    END IF;
  END LOOP;
END $$;

-- 2. Mettre à jour create_store_onboarding avec gen_random_uuid() + protection anti-doublon
CREATE OR REPLACE FUNCTION public.create_store_onboarding(
  p_name TEXT,
  p_name_ar TEXT DEFAULT NULL,
  p_slug TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_address TEXT DEFAULT NULL,
  p_city TEXT DEFAULT NULL,
  p_preferred_lang public.app_lang DEFAULT 'fr',
  p_business_type TEXT DEFAULT 'other'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id           UUID := auth.uid();
  v_existing_store_id UUID;
  v_store_id          UUID;
  v_slug              TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Utilisateur non authentifié');
  END IF;

  -- Si l'utilisateur possède déjà une boutique active, retourner son ID sans créer de doublon
  SELECT sm.store_id INTO v_existing_store_id
  FROM public.store_members sm
  WHERE sm.user_id = v_user_id
    AND sm.is_active = TRUE
  LIMIT 1;

  IF v_existing_store_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', TRUE, 'store_id', v_existing_store_id, 'already_exists', TRUE);
  END IF;

  IF p_name IS NULL OR length(trim(p_name)) < 2 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Le nom de la boutique est requis');
  END IF;

  v_store_id := gen_random_uuid();
  v_slug := COALESCE(NULLIF(trim(p_slug), ''), 'store-' || substr(gen_random_uuid()::text, 1, 8));

  INSERT INTO public.stores (
    id, name, name_ar, slug, phone, address, city, country, currency, preferred_lang
  ) VALUES (
    v_store_id,
    trim(p_name),
    NULLIF(trim(COALESCE(p_name_ar, '')), ''),
    v_slug,
    NULLIF(trim(COALESCE(p_phone, '')), ''),
    NULLIF(trim(COALESCE(p_address, '')), ''),
    NULLIF(trim(COALESCE(p_city, '')), ''),
    'TN',
    'TND',
    COALESCE(p_preferred_lang, 'fr')
  );

  INSERT INTO public.store_members (store_id, user_id, role, is_active, joined_at)
  VALUES (v_store_id, v_user_id, 'owner', TRUE, NOW());

  INSERT INTO public.store_settings (store_id, extra)
  VALUES (
    v_store_id,
    jsonb_build_object('business_type', COALESCE(NULLIF(trim(p_business_type), ''), 'other'))
  );

  INSERT INTO public.subscriptions (store_id, plan, status, trial_ends_at)
  VALUES (v_store_id, 'free', 'trialing', NOW() + INTERVAL '14 days');

  INSERT INTO public.profiles (id, preferred_lang)
  VALUES (v_user_id, COALESCE(p_preferred_lang, 'fr'))
  ON CONFLICT (id) DO UPDATE
    SET preferred_lang = EXCLUDED.preferred_lang,
        updated_at = NOW();

  RETURN jsonb_build_object('success', TRUE, 'store_id', v_store_id, 'slug', v_slug);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', FALSE, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_store_onboarding(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, public.app_lang, TEXT
) TO authenticated;

NOTIFY pgrst, 'reload schema';
