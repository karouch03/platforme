-- ============================================================================
-- MIGRATION 005 : Dépenses, Archive Documentaire, Notifications & RLS
-- ============================================================================

-- 1. Types ENUM (création sécurisée si absents)
DO $$ BEGIN
  CREATE TYPE public.payment_method AS ENUM (
    'cash', 'card', 'bank_transfer', 'check', 'credit', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.document_type AS ENUM (
    'purchase_invoice',
    'sale_receipt',
    'expense_receipt',
    'warranty',
    'maintenance',
    'contract',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.notification_type AS ENUM (
    'low_stock',
    'out_of_stock',
    'invoice_due',
    'payment_received',
    'new_member',
    'subscription_expiry',
    'system'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Table : expense_categories
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id   UUID REFERENCES public.stores(id) ON DELETE CASCADE, -- NULL = catégorie système globale
  name       TEXT NOT NULL,
  name_ar    TEXT,
  name_fr    TEXT,
  icon       TEXT,
  color      TEXT,
  is_system  BOOLEAN NOT NULL DEFAULT FALSE,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS expcat_store_idx ON public.expense_categories(store_id);
CREATE UNIQUE INDEX IF NOT EXISTS expcat_system_name_uidx
  ON public.expense_categories (lower(name))
  WHERE store_id IS NULL;

-- Seed idempotent des 6 catégories système
INSERT INTO public.expense_categories (store_id, name, name_ar, name_fr, is_system)
VALUES
  (NULL, 'Loyer',       'الإيجار', 'Loyer',       TRUE),
  (NULL, 'Services',    'الخدمات', 'Services',    TRUE),
  (NULL, 'Salaires',    'الرواتب', 'Salaires',    TRUE),
  (NULL, 'Transport',   'النقل',   'Transport',   TRUE),
  (NULL, 'Maintenance', 'الصيانة', 'Maintenance', TRUE),
  (NULL, 'Autres',      'أخرى',    'Autres',      TRUE)
ON CONFLICT DO NOTHING;

-- 3. Table : documents
CREATE TABLE IF NOT EXISTS public.documents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id          UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,

  document_type     public.document_type NOT NULL,
  title             TEXT NOT NULL,

  reference_type    TEXT,
  reference_id      UUID,

  storage_bucket    TEXT NOT NULL,
  storage_path      TEXT NOT NULL,
  file_name         TEXT NOT NULL,
  file_size         BIGINT,
  mime_type         TEXT,

  ai_extracted_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_confidence     NUMERIC(5,2),
  is_ai_reviewed    BOOLEAN NOT NULL DEFAULT FALSE,

  tags              TEXT[],
  notes             TEXT,

  uploaded_by       UUID REFERENCES auth.users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS docs_store_idx ON public.documents(store_id);
CREATE INDEX IF NOT EXISTS docs_type_idx  ON public.documents(document_type);
CREATE INDEX IF NOT EXISTS docs_ref_idx   ON public.documents(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS docs_tags_idx  ON public.documents USING gin(tags);
CREATE INDEX IF NOT EXISTS docs_title_idx ON public.documents USING gin(to_tsvector('simple', title));

DROP TRIGGER IF EXISTS documents_updated_at ON public.documents;
CREATE TRIGGER documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Table : expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id       UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  category_id    UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL,

  description    TEXT NOT NULL,
  description_ar TEXT,
  amount         NUMERIC(12,3) NOT NULL,
  expense_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method public.payment_method NOT NULL DEFAULT 'cash',

  document_id    UUID REFERENCES public.documents(id) ON DELETE SET NULL,

  notes          TEXT,
  created_by     UUID REFERENCES auth.users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS expenses_store_idx    ON public.expenses(store_id);
CREATE INDEX IF NOT EXISTS expenses_category_idx ON public.expenses(category_id);
CREATE INDEX IF NOT EXISTS expenses_date_idx     ON public.expenses(expense_date DESC);

DROP TRIGGER IF EXISTS expenses_updated_at ON public.expenses;
CREATE TRIGGER expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Liaison FK différée sur purchase_invoices.document_id
DO $$ BEGIN
  ALTER TABLE public.purchase_invoices
    ADD CONSTRAINT fk_pi_document
    FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 5. Table : notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id       UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id        UUID REFERENCES auth.users(id) ON DELETE CASCADE,

  type           public.notification_type NOT NULL,
  title          TEXT NOT NULL,
  title_ar       TEXT,
  message        TEXT,
  message_ar     TEXT,

  reference_type TEXT,
  reference_id   UUID,

  is_read        BOOLEAN NOT NULL DEFAULT FALSE,
  read_at        TIMESTAMPTZ,

  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notif_store_idx ON public.notifications(store_id);
CREATE INDEX IF NOT EXISTS notif_user_idx  ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS notif_date_idx  ON public.notifications(created_at DESC);

-- 6. RLS
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications      ENABLE ROW LEVEL SECURITY;

-- expense_categories
DROP POLICY IF EXISTS "expcat_select" ON public.expense_categories;
CREATE POLICY "expcat_select" ON public.expense_categories
  FOR SELECT USING (store_id IS NULL OR public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "expcat_write" ON public.expense_categories;
CREATE POLICY "expcat_write" ON public.expense_categories
  FOR INSERT WITH CHECK (
    public.is_super_admin()
    OR (store_id IS NOT NULL AND public.has_store_role(store_id, 'manager'))
  );

DROP POLICY IF EXISTS "expcat_update" ON public.expense_categories;
CREATE POLICY "expcat_update" ON public.expense_categories
  FOR UPDATE
  USING (public.is_super_admin() OR (store_id IS NOT NULL AND public.has_store_role(store_id, 'manager')))
  WITH CHECK (public.is_super_admin() OR (store_id IS NOT NULL AND public.has_store_role(store_id, 'manager')));

DROP POLICY IF EXISTS "expcat_delete" ON public.expense_categories;
CREATE POLICY "expcat_delete" ON public.expense_categories
  FOR DELETE USING (
    public.is_super_admin()
    OR (store_id IS NOT NULL AND is_system = FALSE AND public.has_store_role(store_id, 'owner'))
  );

-- expenses
DROP POLICY IF EXISTS "expenses_select" ON public.expenses;
CREATE POLICY "expenses_select" ON public.expenses
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "expenses_write" ON public.expenses;
CREATE POLICY "expenses_write" ON public.expenses
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'accountant'));

DROP POLICY IF EXISTS "expenses_update" ON public.expenses;
CREATE POLICY "expenses_update" ON public.expenses
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'accountant'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'accountant'));

DROP POLICY IF EXISTS "expenses_delete" ON public.expenses;
CREATE POLICY "expenses_delete" ON public.expenses
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

-- documents
DROP POLICY IF EXISTS "docs_select" ON public.documents;
CREATE POLICY "docs_select" ON public.documents
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "docs_write" ON public.documents;
CREATE POLICY "docs_write" ON public.documents
  FOR INSERT WITH CHECK (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "docs_update" ON public.documents;
CREATE POLICY "docs_update" ON public.documents
  FOR UPDATE
  USING (public.is_super_admin() OR public.has_store_role(store_id, 'manager'))
  WITH CHECK (public.is_super_admin() OR public.has_store_role(store_id, 'manager'));

DROP POLICY IF EXISTS "docs_delete" ON public.documents;
CREATE POLICY "docs_delete" ON public.documents
  FOR DELETE USING (public.is_super_admin() OR public.has_store_role(store_id, 'owner'));

-- notifications
DROP POLICY IF EXISTS "notif_select" ON public.notifications;
CREATE POLICY "notif_select" ON public.notifications
  FOR SELECT USING (
    public.is_super_admin()
    OR user_id = auth.uid()
    OR (user_id IS NULL AND public.is_store_member(store_id))
  );

DROP POLICY IF EXISTS "notif_update" ON public.notifications;
CREATE POLICY "notif_update" ON public.notifications
  FOR UPDATE
  USING (
    public.is_super_admin()
    OR user_id = auth.uid()
    OR (user_id IS NULL AND public.is_store_member(store_id))
  )
  WITH CHECK (
    public.is_super_admin()
    OR user_id = auth.uid()
    OR (user_id IS NULL AND public.is_store_member(store_id))
  );

NOTIFY pgrst, 'reload schema';
