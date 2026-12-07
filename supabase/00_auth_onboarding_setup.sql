-- ============================================================================
-- PIXORA — Script SQL unifié : Fondations Auth, Onboarding & App Shell
-- À exécuter dans : Supabase Dashboard -> SQL Editor
-- Idempotent : peut être relancé sans casser les objets déjà créés.
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- 2. Types ENUM (création sécurisée si absents)
DO $$ BEGIN
  CREATE TYPE public.app_lang AS ENUM ('ar', 'fr');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.member_role AS ENUM (
    'super_admin',
    'owner',
    'manager',
    'cashier',
    'accountant',
    'viewer'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.subscription_status AS ENUM (
    'trialing',
    'active',
    'past_due',
    'canceled',
    'paused'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.subscription_plan AS ENUM (
    'free',
    'starter',
    'pro',
    'enterprise'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Fonction utilitaire updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 4. Tables principales (Auth, Boutiques, Membres, Paramètres)

-- 4.1 profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name       TEXT,
  avatar_url      TEXT,
  phone           TEXT,
  preferred_lang  public.app_lang NOT NULL DEFAULT 'fr',
  is_super_admin  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Trigger création automatique de profil à l'inscription
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lang public.app_lang := 'fr';
BEGIN
  IF (NEW.raw_user_meta_data->>'preferred_lang') IN ('ar', 'fr') THEN
    v_lang := (NEW.raw_user_meta_data->>'preferred_lang')::public.app_lang;
  END IF;

  INSERT INTO public.profiles (id, full_name, preferred_lang)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    v_lang
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill pour les utilisateurs déjà inscrits avant l'exécution de ce script
INSERT INTO public.profiles (id, full_name, preferred_lang)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data->>'full_name', ''),
  CASE
    WHEN (u.raw_user_meta_data->>'preferred_lang') IN ('ar', 'fr')
      THEN (u.raw_user_meta_data->>'preferred_lang')::public.app_lang
    ELSE 'fr'::public.app_lang
  END
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 4.2 stores
CREATE TABLE IF NOT EXISTS public.stores (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL,
  name_ar             TEXT,
  slug                TEXT UNIQUE NOT NULL,
  logo_url            TEXT,
  phone               TEXT,
  email               TEXT,
  address             TEXT,
  address_ar          TEXT,
  city                TEXT,
  country             TEXT NOT NULL DEFAULT 'TN',
  currency            TEXT NOT NULL DEFAULT 'TND',
  preferred_lang      public.app_lang NOT NULL DEFAULT 'fr',
  tax_number          TEXT,
  invoice_footer      TEXT,
  invoice_footer_ar   TEXT,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS stores_updated_at ON public.stores;
CREATE TRIGGER stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.3 subscriptions
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id              UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  plan                  public.subscription_plan NOT NULL DEFAULT 'free',
  status                public.subscription_status NOT NULL DEFAULT 'trialing',
  trial_ends_at         TIMESTAMPTZ,
  current_period_start  TIMESTAMPTZ,
  current_period_end    TIMESTAMPTZ,
  canceled_at           TIMESTAMPTZ,
  external_ref          TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_store_unique ON public.subscriptions(store_id);

DROP TRIGGER IF EXISTS subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.4 feature_flags
CREATE TABLE IF NOT EXISTS public.feature_flags (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  flag_name   TEXT NOT NULL,
  is_enabled  BOOLEAN NOT NULL DEFAULT FALSE,
  config      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, flag_name)
);

-- 4.5 store_members
CREATE TABLE IF NOT EXISTS public.store_members (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role        public.member_role NOT NULL DEFAULT 'viewer',
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  invited_by  UUID REFERENCES auth.users(id),
  joined_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id, user_id)
);

CREATE INDEX IF NOT EXISTS store_members_user_idx ON public.store_members(user_id);
CREATE INDEX IF NOT EXISTS store_members_store_idx ON public.store_members(store_id);

DROP TRIGGER IF EXISTS store_members_updated_at ON public.store_members;
CREATE TRIGGER store_members_updated_at
  BEFORE UPDATE ON public.store_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.6 store_settings
CREATE TABLE IF NOT EXISTS public.store_settings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id                UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  invoice_prefix          TEXT DEFAULT 'FAC',
  next_invoice_number     INTEGER NOT NULL DEFAULT 1,
  show_tax_on_invoice     BOOLEAN NOT NULL DEFAULT FALSE,
  tax_rate                NUMERIC(5,2) DEFAULT 0,
  low_stock_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  low_stock_email         BOOLEAN NOT NULL DEFAULT FALSE,
  pos_require_customer    BOOLEAN NOT NULL DEFAULT FALSE,
  pos_print_receipt       BOOLEAN NOT NULL DEFAULT TRUE,
  theme                   TEXT DEFAULT 'light',
  extra                   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (store_id)
);

DROP TRIGGER IF EXISTS store_settings_updated_at ON public.store_settings;
CREATE TRIGGER store_settings_updated_at
  BEFORE UPDATE ON public.store_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Fonctions helper pour RLS (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.current_store_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', TRUE)::jsonb->>'store_id', '')::UUID;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.is_super_admin FROM public.profiles p WHERE p.id = auth.uid()),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_store_member(p_store_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.store_members sm
    WHERE sm.store_id = p_store_id
      AND sm.user_id = auth.uid()
      AND sm.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.has_store_role(p_store_id UUID, p_min_role public.member_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.store_members sm
    WHERE sm.store_id = p_store_id
      AND sm.user_id = auth.uid()
      AND sm.is_active = TRUE
      AND sm.role = ANY (
        CASE p_min_role
          WHEN 'viewer'      THEN ARRAY['viewer','cashier','accountant','manager','owner','super_admin']::public.member_role[]
          WHEN 'cashier'     THEN ARRAY['cashier','manager','owner','super_admin']::public.member_role[]
          WHEN 'accountant'  THEN ARRAY['accountant','manager','owner','super_admin']::public.member_role[]
          WHEN 'manager'     THEN ARRAY['manager','owner','super_admin']::public.member_role[]
          WHEN 'owner'       THEN ARRAY['owner','super_admin']::public.member_role[]
          WHEN 'super_admin' THEN ARRAY['super_admin']::public.member_role[]
        END
      )
  );
$$;

-- 6. Activation RLS + Politiques
ALTER TABLE public.profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

-- 6.1 profiles (inclut la lecture des co-membres d'une même boutique)
DROP POLICY IF EXISTS "profiles_self_read" ON public.profiles;
DROP POLICY IF EXISTS "profiles_store_members_read" ON public.profiles;
CREATE POLICY "profiles_store_members_read" ON public.profiles
  FOR SELECT
  USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.store_members me
      JOIN public.store_members teammate ON teammate.store_id = me.store_id
      WHERE me.user_id = auth.uid()
        AND me.is_active = TRUE
        AND teammate.user_id = profiles.id
    )
  );

DROP POLICY IF EXISTS "profiles_self_insert" ON public.profiles;
CREATE POLICY "profiles_self_insert" ON public.profiles
  FOR INSERT
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_self_update" ON public.profiles;
CREATE POLICY "profiles_self_update" ON public.profiles
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 6.2 stores
DROP POLICY IF EXISTS "stores_member_select" ON public.stores;
CREATE POLICY "stores_member_select" ON public.stores
  FOR SELECT
  USING (public.is_super_admin() OR public.is_store_member(id));

DROP POLICY IF EXISTS "stores_owner_update" ON public.stores;
CREATE POLICY "stores_owner_update" ON public.stores
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(id, 'owner'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(id, 'owner'));

DROP POLICY IF EXISTS "stores_superadmin_insert" ON public.stores;
CREATE POLICY "stores_superadmin_insert" ON public.stores
  FOR INSERT
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "stores_superadmin_delete" ON public.stores;
CREATE POLICY "stores_superadmin_delete" ON public.stores
  FOR DELETE
  USING (public.is_super_admin());

-- 6.3 subscriptions
DROP POLICY IF EXISTS "subscriptions_member_select" ON public.subscriptions;
CREATE POLICY "subscriptions_member_select" ON public.subscriptions
  FOR SELECT
  USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "subscriptions_superadmin_all" ON public.subscriptions;
CREATE POLICY "subscriptions_superadmin_all" ON public.subscriptions
  FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 6.4 feature_flags
DROP POLICY IF EXISTS "feature_flags_member_select" ON public.feature_flags;
CREATE POLICY "feature_flags_member_select" ON public.feature_flags
  FOR SELECT
  USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "feature_flags_superadmin_write" ON public.feature_flags;
CREATE POLICY "feature_flags_superadmin_write" ON public.feature_flags
  FOR INSERT
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "feature_flags_superadmin_update" ON public.feature_flags;
CREATE POLICY "feature_flags_superadmin_update" ON public.feature_flags
  FOR UPDATE
  USING (public.is_super_admin());

-- 6.5 store_members
DROP POLICY IF EXISTS "store_members_select" ON public.store_members;
CREATE POLICY "store_members_select" ON public.store_members
  FOR SELECT
  USING (
    public.is_super_admin()
    OR user_id = auth.uid()
    OR public.is_store_member(store_id)
  );

DROP POLICY IF EXISTS "store_members_manager_insert" ON public.store_members;
CREATE POLICY "store_members_manager_insert" ON public.store_members
  FOR INSERT
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "store_members_manager_update" ON public.store_members;
CREATE POLICY "store_members_manager_update" ON public.store_members
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'owner'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'owner'));

DROP POLICY IF EXISTS "store_members_owner_delete" ON public.store_members;
CREATE POLICY "store_members_owner_delete" ON public.store_members
  FOR DELETE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'owner'));

-- 6.6 store_settings
DROP POLICY IF EXISTS "settings_select" ON public.store_settings;
CREATE POLICY "settings_select" ON public.store_settings
  FOR SELECT
  USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "settings_write" ON public.store_settings;
CREATE POLICY "settings_write" ON public.store_settings
  FOR ALL
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'owner'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'owner'));

-- 7. Fonction RPC atomique d'Onboarding (SECURITY DEFINER)
-- Crée la boutique, associe l'utilisateur comme 'owner', initialise store_settings + subscription + profile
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

  -- Si l'utilisateur possède déjà une boutique active, retourner son ID sans doublon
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

-- 8. Permissions d'accès API Supabase (PostgREST)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.create_store_onboarding(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, public.app_lang, TEXT
) TO authenticated;

-- 9. Rechargement du cache de schéma PostgREST
NOTIFY pgrst, 'reload schema';
