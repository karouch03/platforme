-- ============================================================================
-- MIGRATION 004 : Clients, Ventes, POS, Paiements clients & RLS
-- ============================================================================

-- 1. Types ENUM (création sécurisée si absents)
DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM ('unpaid', 'partial', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_method AS ENUM (
    'cash', 'card', 'bank_transfer', 'check', 'credit', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.sale_source AS ENUM ('pos', 'manual', 'import');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Table : customers
CREATE TABLE IF NOT EXISTS public.customers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id            UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,

  name                TEXT NOT NULL,
  phone               TEXT,
  email               TEXT,
  address             TEXT,

  total_purchases     NUMERIC(12,3) NOT NULL DEFAULT 0,
  total_paid          NUMERIC(12,3) NOT NULL DEFAULT 0,
  credit_balance      NUMERIC(12,3) GENERATED ALWAYS AS (total_purchases - total_paid) STORED,
  last_transaction_at TIMESTAMPTZ,

  notes               TEXT,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS customers_store_idx  ON public.customers(store_id);
CREATE INDEX IF NOT EXISTS customers_phone_idx  ON public.customers(store_id, phone);
CREATE INDEX IF NOT EXISTS customers_search_idx ON public.customers
  USING gin(to_tsvector('simple', COALESCE(name, '') || ' ' || COALESCE(phone, '')));

DROP TRIGGER IF EXISTS customers_updated_at ON public.customers;
CREATE TRIGGER customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Table : sales
CREATE TABLE IF NOT EXISTS public.sales (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  customer_id     UUID REFERENCES public.customers(id) ON DELETE SET NULL,

  sale_number     TEXT NOT NULL,
  sale_date       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source          public.sale_source NOT NULL DEFAULT 'pos',

  subtotal        NUMERIC(12,3) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,3) NOT NULL DEFAULT 0,
  tax_amount      NUMERIC(12,3) NOT NULL DEFAULT 0,
  total_amount    NUMERIC(12,3) NOT NULL DEFAULT 0,
  amount_paid     NUMERIC(12,3) NOT NULL DEFAULT 0,
  amount_due      NUMERIC(12,3) GENERATED ALWAYS AS (total_amount - amount_paid) STORED,

  payment_status  public.payment_status NOT NULL DEFAULT 'unpaid',

  receipt_printed BOOLEAN NOT NULL DEFAULT FALSE,
  receipt_url     TEXT,

  notes           TEXT,
  created_by      UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (store_id, sale_number)
);

CREATE SEQUENCE IF NOT EXISTS public.sale_number_seq;

CREATE INDEX IF NOT EXISTS sales_store_idx    ON public.sales(store_id);
CREATE INDEX IF NOT EXISTS sales_customer_idx ON public.sales(customer_id);
CREATE INDEX IF NOT EXISTS sales_date_idx     ON public.sales(sale_date DESC);
CREATE INDEX IF NOT EXISTS sales_status_idx   ON public.sales(payment_status);

DROP TRIGGER IF EXISTS sales_updated_at ON public.sales;
CREATE TRIGGER sales_updated_at
  BEFORE UPDATE ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Table : sale_lines
CREATE TABLE IF NOT EXISTS public.sale_lines (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id       UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  store_id      UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id    UUID REFERENCES public.products(id) ON DELETE RESTRICT,

  description   TEXT,
  quantity      NUMERIC(12,3) NOT NULL,
  unit_price    NUMERIC(12,3) NOT NULL,
  unit_cost     NUMERIC(12,3),
  discount_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  line_total    NUMERIC(12,3) GENERATED ALWAYS AS
                  (quantity * unit_price * (1 - discount_rate / 100)) STORED,

  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sl_sale_idx    ON public.sale_lines(sale_id);
CREATE INDEX IF NOT EXISTS sl_product_idx ON public.sale_lines(product_id);
CREATE INDEX IF NOT EXISTS sl_store_idx   ON public.sale_lines(store_id);

-- 5. Table : sale_payments
CREATE TABLE IF NOT EXISTS public.sale_payments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id        UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  store_id       UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,

  amount         NUMERIC(12,3) NOT NULL,
  payment_method public.payment_method NOT NULL,
  payment_date   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reference      TEXT,
  notes          TEXT,

  created_by     UUID REFERENCES auth.users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS salpay_sale_idx  ON public.sale_payments(sale_id);
CREATE INDEX IF NOT EXISTS salpay_store_idx ON public.sale_payments(store_id);

-- 6. Table : customer_payments
CREATE TABLE IF NOT EXISTS public.customer_payments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id       UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  customer_id    UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  sale_id        UUID REFERENCES public.sales(id) ON DELETE SET NULL,

  amount         NUMERIC(12,3) NOT NULL,
  payment_method public.payment_method NOT NULL DEFAULT 'cash',
  payment_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  reference      TEXT,
  notes          TEXT,

  created_by     UUID REFERENCES auth.users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS custpay_store_idx    ON public.customer_payments(store_id);
CREATE INDEX IF NOT EXISTS custpay_customer_idx ON public.customer_payments(customer_id);

-- 7. RLS
ALTER TABLE public.customers         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_lines        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_payments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_payments ENABLE ROW LEVEL SECURITY;

-- customers
DROP POLICY IF EXISTS "customers_select" ON public.customers;
CREATE POLICY "customers_select" ON public.customers
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "customers_write" ON public.customers;
CREATE POLICY "customers_write" ON public.customers
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'));

DROP POLICY IF EXISTS "customers_update" ON public.customers;
CREATE POLICY "customers_update" ON public.customers
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'));

DROP POLICY IF EXISTS "customers_delete" ON public.customers;
CREATE POLICY "customers_delete" ON public.customers
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

-- sales
DROP POLICY IF EXISTS "sales_select" ON public.sales;
CREATE POLICY "sales_select" ON public.sales
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "sales_write" ON public.sales;
CREATE POLICY "sales_write" ON public.sales
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'));

DROP POLICY IF EXISTS "sales_update" ON public.sales;
CREATE POLICY "sales_update" ON public.sales
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'));

DROP POLICY IF EXISTS "sales_delete" ON public.sales;
CREATE POLICY "sales_delete" ON public.sales
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

-- sale_lines (immuables après création)
DROP POLICY IF EXISTS "sl_select" ON public.sale_lines;
CREATE POLICY "sl_select" ON public.sale_lines
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "sl_write" ON public.sale_lines;
CREATE POLICY "sl_write" ON public.sale_lines
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'));

DROP POLICY IF EXISTS "sl_no_direct_write" ON public.sale_lines;
CREATE POLICY "sl_no_direct_write" ON public.sale_lines
  FOR UPDATE USING (FALSE);

DROP POLICY IF EXISTS "sl_no_direct_delete" ON public.sale_lines;
CREATE POLICY "sl_no_direct_delete" ON public.sale_lines
  FOR DELETE USING (FALSE);

-- sale_payments
DROP POLICY IF EXISTS "salpay_select" ON public.sale_payments;
CREATE POLICY "salpay_select" ON public.sale_payments
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "salpay_write" ON public.sale_payments;
CREATE POLICY "salpay_write" ON public.sale_payments
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'));

-- customer_payments
DROP POLICY IF EXISTS "custpay_select" ON public.customer_payments;
CREATE POLICY "custpay_select" ON public.customer_payments
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "custpay_write" ON public.customer_payments;
CREATE POLICY "custpay_write" ON public.customer_payments
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'cashier'));

NOTIFY pgrst, 'reload schema';
