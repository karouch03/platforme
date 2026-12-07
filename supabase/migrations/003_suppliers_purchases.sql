-- ============================================================================
-- MIGRATION 003 : Fournisseurs, Factures d'achat, Paiements & RLS
-- ============================================================================

-- 1. Types ENUM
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

-- 2. Table : suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  address         TEXT,
  tax_number      TEXT,

  total_purchases NUMERIC(12,3) NOT NULL DEFAULT 0,
  total_paid      NUMERIC(12,3) NOT NULL DEFAULT 0,
  balance_due     NUMERIC(12,3) GENERATED ALWAYS AS (total_purchases - total_paid) STORED,

  notes           TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS suppliers_store_idx ON public.suppliers(store_id);

DROP TRIGGER IF EXISTS suppliers_updated_at ON public.suppliers;
CREATE TRIGGER suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Table : purchase_invoices
CREATE TABLE IF NOT EXISTS public.purchase_invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  supplier_id     UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,

  invoice_number  TEXT,
  invoice_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date        DATE,

  subtotal        NUMERIC(12,3) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,3) NOT NULL DEFAULT 0,
  tax_amount      NUMERIC(12,3) NOT NULL DEFAULT 0,
  total_amount    NUMERIC(12,3) NOT NULL DEFAULT 0,
  amount_paid     NUMERIC(12,3) NOT NULL DEFAULT 0,
  amount_due      NUMERIC(12,3) GENERATED ALWAYS AS (total_amount - amount_paid) STORED,

  payment_status  public.payment_status NOT NULL DEFAULT 'unpaid',

  source          TEXT NOT NULL DEFAULT 'manual',
  document_id     UUID,

  is_validated    BOOLEAN NOT NULL DEFAULT FALSE,
  validated_at    TIMESTAMPTZ,
  validated_by    UUID REFERENCES auth.users(id),

  notes           TEXT,
  created_by      UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS pi_store_idx    ON public.purchase_invoices(store_id);
CREATE INDEX IF NOT EXISTS pi_supplier_idx ON public.purchase_invoices(supplier_id);
CREATE INDEX IF NOT EXISTS pi_status_idx   ON public.purchase_invoices(payment_status);
CREATE INDEX IF NOT EXISTS pi_date_idx     ON public.purchase_invoices(invoice_date DESC);

DROP TRIGGER IF EXISTS pi_updated_at ON public.purchase_invoices;
CREATE TRIGGER pi_updated_at
  BEFORE UPDATE ON public.purchase_invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Table : purchase_invoice_lines
CREATE TABLE IF NOT EXISTS public.purchase_invoice_lines (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_invoice_id UUID NOT NULL REFERENCES public.purchase_invoices(id) ON DELETE CASCADE,
  store_id            UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id          UUID REFERENCES public.products(id) ON DELETE RESTRICT,

  description         TEXT,
  quantity            NUMERIC(12,3) NOT NULL,
  unit_price          NUMERIC(12,3) NOT NULL,
  discount_rate       NUMERIC(5,2) NOT NULL DEFAULT 0,
  line_total          NUMERIC(12,3) GENERATED ALWAYS AS
                        (quantity * unit_price * (1 - discount_rate / 100)) STORED,

  update_product_cost BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order          INTEGER NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS pil_invoice_idx ON public.purchase_invoice_lines(purchase_invoice_id);
CREATE INDEX IF NOT EXISTS pil_product_idx ON public.purchase_invoice_lines(product_id);
CREATE INDEX IF NOT EXISTS pil_store_idx   ON public.purchase_invoice_lines(store_id);

-- 5. Table : supplier_payments
CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  supplier_id     UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,

  amount          NUMERIC(12,3) NOT NULL,
  payment_method  public.payment_method NOT NULL DEFAULT 'cash',
  payment_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  reference       TEXT,
  notes           TEXT,

  created_by      UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sp_store_idx    ON public.supplier_payments(store_id);
CREATE INDEX IF NOT EXISTS sp_supplier_idx ON public.supplier_payments(supplier_id);

-- 6. Table : supplier_payment_lines
CREATE TABLE IF NOT EXISTS public.supplier_payment_lines (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_payment_id UUID NOT NULL REFERENCES public.supplier_payments(id) ON DELETE CASCADE,
  purchase_invoice_id UUID NOT NULL REFERENCES public.purchase_invoices(id) ON DELETE RESTRICT,
  amount_applied      NUMERIC(12,3) NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS spl_payment_idx ON public.supplier_payment_lines(supplier_payment_id);
CREATE INDEX IF NOT EXISTS spl_invoice_idx ON public.supplier_payment_lines(purchase_invoice_id);

-- 7. RLS
ALTER TABLE public.suppliers              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_invoices      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_invoice_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payment_lines ENABLE ROW LEVEL SECURITY;

-- suppliers
DROP POLICY IF EXISTS "suppliers_select" ON public.suppliers;
CREATE POLICY "suppliers_select" ON public.suppliers
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "suppliers_write" ON public.suppliers;
CREATE POLICY "suppliers_write" ON public.suppliers
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "suppliers_update" ON public.suppliers;
CREATE POLICY "suppliers_update" ON public.suppliers
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "suppliers_delete" ON public.suppliers;
CREATE POLICY "suppliers_delete" ON public.suppliers
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'owner'));

-- purchase_invoices
DROP POLICY IF EXISTS "pi_select" ON public.purchase_invoices;
CREATE POLICY "pi_select" ON public.purchase_invoices
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "pi_write" ON public.purchase_invoices;
CREATE POLICY "pi_write" ON public.purchase_invoices
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "pi_update" ON public.purchase_invoices;
CREATE POLICY "pi_update" ON public.purchase_invoices
  FOR UPDATE
  USING (public.is_super_admin() OR (public.has_store_role(store_id, 'manager') AND is_validated = FALSE))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "pi_delete" ON public.purchase_invoices;
CREATE POLICY "pi_delete" ON public.purchase_invoices
  FOR DELETE USING (public.is_super_admin() OR (public.has_store_role(store_id, 'owner') AND is_validated = FALSE));

-- purchase_invoice_lines
DROP POLICY IF EXISTS "pil_select" ON public.purchase_invoice_lines;
CREATE POLICY "pil_select" ON public.purchase_invoice_lines
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "pil_write" ON public.purchase_invoice_lines;
CREATE POLICY "pil_write" ON public.purchase_invoice_lines
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "pil_update" ON public.purchase_invoice_lines;
CREATE POLICY "pil_update" ON public.purchase_invoice_lines
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "pil_delete" ON public.purchase_invoice_lines;
CREATE POLICY "pil_delete" ON public.purchase_invoice_lines
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

-- supplier_payments
DROP POLICY IF EXISTS "sp_select" ON public.supplier_payments;
CREATE POLICY "sp_select" ON public.supplier_payments
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "sp_write" ON public.supplier_payments;
CREATE POLICY "sp_write" ON public.supplier_payments
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "sp_update" ON public.supplier_payments;
CREATE POLICY "sp_update" ON public.supplier_payments
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

-- supplier_payment_lines
DROP POLICY IF EXISTS "spl_select" ON public.supplier_payment_lines;
CREATE POLICY "spl_select" ON public.supplier_payment_lines
  FOR SELECT USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.supplier_payments sp
      WHERE sp.id = supplier_payment_id
        AND public.is_store_member(sp.store_id)
    )
  );

DROP POLICY IF EXISTS "spl_write" ON public.supplier_payment_lines;
CREATE POLICY "spl_write" ON public.supplier_payment_lines
  FOR INSERT WITH CHECK (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.supplier_payments sp
      WHERE sp.id = supplier_payment_id
        AND public.has_store_role(sp.store_id, 'manager')
    )
  );

NOTIFY pgrst, 'reload schema';
