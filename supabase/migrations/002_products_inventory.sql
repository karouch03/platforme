-- ============================================================================
-- MIGRATION 002 : Produits, Catégories, Mouvements de Stock & RLS
-- ============================================================================

-- 1. Type ENUM : mouvement de stock
DO $$ BEGIN
  CREATE TYPE public.stock_movement_type AS ENUM (
    'purchase_in',       -- entrée suite à facture d'achat validée
    'sale_out',          -- sortie suite à vente validée
    'adjustment_in',     -- ajustement positif manuel
    'adjustment_out',    -- ajustement négatif manuel
    'return_in',         -- retour client
    'return_out',        -- retour fournisseur
    'initial'            -- stock initial à la création du produit
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Table : categories
CREATE TABLE IF NOT EXISTS public.categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  name_ar     TEXT,
  name_fr     TEXT,
  color       TEXT,
  icon        TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS categories_store_idx ON public.categories(store_id);

DROP TRIGGER IF EXISTS categories_updated_at ON public.categories;
CREATE TRIGGER categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Table : products
CREATE TABLE IF NOT EXISTS public.products (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id          UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  category_id       UUID REFERENCES public.categories(id) ON DELETE SET NULL,

  sku               TEXT,
  barcode           TEXT,

  name              TEXT NOT NULL,
  name_ar           TEXT,
  name_fr           TEXT,
  description       TEXT,
  description_ar    TEXT,

  purchase_price    NUMERIC(12,3) NOT NULL DEFAULT 0,
  selling_price     NUMERIC(12,3) NOT NULL DEFAULT 0,

  quantity          NUMERIC(12,3) NOT NULL DEFAULT 0,
  low_stock_alert   NUMERIC(12,3) NOT NULL DEFAULT 5,

  image_url         TEXT,
  unit              TEXT NOT NULL DEFAULT 'pcs',
  is_available      BOOLEAN NOT NULL DEFAULT TRUE,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,

  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (store_id, barcode),
  UNIQUE (store_id, sku)
);

CREATE INDEX IF NOT EXISTS products_store_idx    ON public.products(store_id);
CREATE INDEX IF NOT EXISTS products_category_idx ON public.products(category_id);
CREATE INDEX IF NOT EXISTS products_barcode_idx  ON public.products(barcode);
CREATE INDEX IF NOT EXISTS products_search_idx   ON public.products
  USING gin(
    to_tsvector(
      'simple',
      COALESCE(name, '') || ' ' || COALESCE(name_ar, '') || ' ' || COALESCE(name_fr, '') || ' ' || COALESCE(barcode, '') || ' ' || COALESCE(sku, '')
    )
  );

DROP TRIGGER IF EXISTS products_updated_at ON public.products;
CREATE TRIGGER products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Table : stock_movements (journal immuable)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id      UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,

  movement_type   public.stock_movement_type NOT NULL,
  quantity        NUMERIC(12,3) NOT NULL,
  quantity_before NUMERIC(12,3) NOT NULL,
  quantity_after  NUMERIC(12,3) NOT NULL,

  reference_type  TEXT,
  reference_id    UUID,

  unit_cost       NUMERIC(12,3),
  note            TEXT,

  performed_by    UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS stock_mvt_store_idx   ON public.stock_movements(store_id);
CREATE INDEX IF NOT EXISTS stock_mvt_product_idx ON public.stock_movements(product_id);
CREATE INDEX IF NOT EXISTS stock_mvt_ref_idx     ON public.stock_movements(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS stock_mvt_date_idx    ON public.stock_movements(created_at DESC);

-- 5. RLS : categories, products, stock_movements
ALTER TABLE public.categories      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- categories
DROP POLICY IF EXISTS "categories_select" ON public.categories;
CREATE POLICY "categories_select" ON public.categories
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "categories_write" ON public.categories;
CREATE POLICY "categories_write" ON public.categories
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "categories_update" ON public.categories;
CREATE POLICY "categories_update" ON public.categories
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "categories_delete" ON public.categories;
CREATE POLICY "categories_delete" ON public.categories
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'owner'));

-- products
DROP POLICY IF EXISTS "products_select" ON public.products;
CREATE POLICY "products_select" ON public.products
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "products_write" ON public.products;
CREATE POLICY "products_write" ON public.products
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "products_update" ON public.products;
CREATE POLICY "products_update" ON public.products
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "products_delete" ON public.products;
CREATE POLICY "products_delete" ON public.products
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'owner'));

-- stock_movements (journal immuable — écriture uniquement via RPC SECURITY DEFINER)
DROP POLICY IF EXISTS "stock_mvt_select" ON public.stock_movements;
CREATE POLICY "stock_mvt_select" ON public.stock_movements
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "stock_mvt_no_direct_write" ON public.stock_movements;
CREATE POLICY "stock_mvt_no_direct_write" ON public.stock_movements
  FOR INSERT WITH CHECK (FALSE);

DROP POLICY IF EXISTS "stock_mvt_no_direct_update" ON public.stock_movements;
CREATE POLICY "stock_mvt_no_direct_update" ON public.stock_movements
  FOR UPDATE USING (FALSE);

DROP POLICY IF EXISTS "stock_mvt_no_direct_delete" ON public.stock_movements;
CREATE POLICY "stock_mvt_no_direct_delete" ON public.stock_movements
  FOR DELETE USING (FALSE);

NOTIFY pgrst, 'reload schema';
