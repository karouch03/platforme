-- ============================================================================
-- MIGRATION 013 : Retours & Avoirs clients (sale_returns, sale_return_items, RPC)
-- ============================================================================

-- 1. Sécuriser les ENUMs nécessaires
DO $$ BEGIN
  CREATE TYPE public.payment_method AS ENUM (
    'cash', 'card', 'bank_transfer', 'check', 'credit', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM ('unpaid', 'partial', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.stock_movement_type AS ENUM (
    'purchase_in', 'sale_out', 'adjustment_in', 'adjustment_out',
    'return_in', 'return_out', 'initial'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Séquence pour la numérotation des retours
CREATE SEQUENCE IF NOT EXISTS public.sale_return_number_seq;

-- 3. Table : sale_returns
CREATE TABLE IF NOT EXISTS public.sale_returns (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id      UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  sale_id       UUID NOT NULL REFERENCES public.sales(id) ON DELETE RESTRICT,
  customer_id   UUID REFERENCES public.customers(id) ON DELETE SET NULL,

  return_number TEXT NOT NULL,
  reason        TEXT,
  refund_method public.payment_method NOT NULL DEFAULT 'cash',
  total_amount  NUMERIC(12,3) NOT NULL DEFAULT 0,
  notes         TEXT,

  created_by    UUID REFERENCES auth.users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (store_id, return_number)
);

CREATE INDEX IF NOT EXISTS sale_returns_store_idx    ON public.sale_returns(store_id);
CREATE INDEX IF NOT EXISTS sale_returns_sale_idx     ON public.sale_returns(sale_id);
CREATE INDEX IF NOT EXISTS sale_returns_customer_idx ON public.sale_returns(customer_id);
CREATE INDEX IF NOT EXISTS sale_returns_date_idx     ON public.sale_returns(created_at DESC);

-- 4. Table : sale_return_items
CREATE TABLE IF NOT EXISTS public.sale_return_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id    UUID NOT NULL REFERENCES public.sale_returns(id) ON DELETE CASCADE,
  store_id     UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  sale_item_id UUID NOT NULL REFERENCES public.sale_lines(id) ON DELETE RESTRICT,
  product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,

  quantity     NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit_price   NUMERIC(12,3) NOT NULL DEFAULT 0,
  subtotal     NUMERIC(12,3) NOT NULL DEFAULT 0,

  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sri_return_idx    ON public.sale_return_items(return_id);
CREATE INDEX IF NOT EXISTS sri_sale_item_idx ON public.sale_return_items(sale_item_id);
CREATE INDEX IF NOT EXISTS sri_product_idx   ON public.sale_return_items(product_id);
CREATE INDEX IF NOT EXISTS sri_store_idx     ON public.sale_return_items(store_id);

-- 5. RLS Policies
ALTER TABLE public.sale_returns      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_return_items ENABLE ROW LEVEL SECURITY;

-- sale_returns : lecture pour membres du store ; écriture uniquement via RPC SECURITY DEFINER
DROP POLICY IF EXISTS "sale_returns_select" ON public.sale_returns;
CREATE POLICY "sale_returns_select" ON public.sale_returns
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "sale_returns_no_direct_insert" ON public.sale_returns;
CREATE POLICY "sale_returns_no_direct_insert" ON public.sale_returns
  FOR INSERT WITH CHECK (FALSE);

DROP POLICY IF EXISTS "sale_returns_no_direct_update" ON public.sale_returns;
CREATE POLICY "sale_returns_no_direct_update" ON public.sale_returns
  FOR UPDATE USING (FALSE);

DROP POLICY IF EXISTS "sale_returns_no_direct_delete" ON public.sale_returns;
CREATE POLICY "sale_returns_no_direct_delete" ON public.sale_returns
  FOR DELETE USING (FALSE);

-- sale_return_items : lecture pour membres du store ; écriture uniquement via RPC SECURITY DEFINER
DROP POLICY IF EXISTS "sri_select" ON public.sale_return_items;
CREATE POLICY "sri_select" ON public.sale_return_items
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "sri_no_direct_insert" ON public.sale_return_items;
CREATE POLICY "sri_no_direct_insert" ON public.sale_return_items
  FOR INSERT WITH CHECK (FALSE);

DROP POLICY IF EXISTS "sri_no_direct_update" ON public.sale_return_items;
CREATE POLICY "sri_no_direct_update" ON public.sale_return_items
  FOR UPDATE USING (FALSE);

DROP POLICY IF EXISTS "sri_no_direct_delete" ON public.sale_return_items;
CREATE POLICY "sri_no_direct_delete" ON public.sale_return_items
  FOR DELETE USING (FALSE);

-- 6. RPC atomique : process_sale_return
CREATE OR REPLACE FUNCTION public.process_sale_return(
  p_store_id      UUID,
  p_sale_id       UUID,
  p_items         JSONB,
  p_refund_method public.payment_method DEFAULT 'cash',
  p_reason        TEXT DEFAULT NULL,
  p_notes         TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_return_id       UUID := gen_random_uuid();
  v_return_number   TEXT;
  v_seq_val         BIGINT;
  v_sale            public.sales%ROWTYPE;
  v_item            JSONB;
  v_sale_line       public.sale_lines%ROWTYPE;
  v_product         public.products%ROWTYPE;
  v_qty             NUMERIC(12,3);
  v_already_ret     NUMERIC(12,3);
  v_eff_unit_price  NUMERIC(12,3);
  v_line_subtotal   NUMERIC(12,3);
  v_total_return    NUMERIC(12,3) := 0;
  v_total_returned  NUMERIC(12,3) := 0;
  v_qty_before      NUMERIC(12,3);
  v_unit_cost       NUMERIC(12,3);
BEGIN
  IF NOT public.has_store_role(p_store_id, 'cashier') AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Droits insuffisants pour enregistrer un retour client';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Le retour doit contenir au moins un article';
  END IF;

  SELECT * INTO v_sale
  FROM public.sales
  WHERE id = p_sale_id
    AND store_id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Facture de vente introuvable dans cette boutique';
  END IF;

  v_seq_val := nextval('public.sale_return_number_seq');
  v_return_number := 'RET-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(v_seq_val::TEXT, 5, '0');

  INSERT INTO public.sale_returns (
    id, store_id, sale_id, customer_id, return_number,
    reason, refund_method, total_amount, notes, created_by
  ) VALUES (
    v_return_id, p_store_id, p_sale_id, v_sale.customer_id, v_return_number,
    p_reason, COALESCE(p_refund_method, 'cash'::public.payment_method), 0, p_notes, auth.uid()
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC(12,3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'La quantité retournée doit être strictement positive';
    END IF;

    SELECT * INTO v_sale_line
    FROM public.sale_lines
    WHERE id = (v_item->>'sale_item_id')::UUID
      AND sale_id = p_sale_id
      AND store_id = p_store_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ligne de vente introuvable : %', v_item->>'sale_item_id';
    END IF;

    IF v_sale_line.product_id IS NULL THEN
      RAISE EXCEPTION 'Impossible de retourner une ligne sans produit associé';
    END IF;

    SELECT COALESCE(SUM(quantity), 0)
    INTO v_already_ret
    FROM public.sale_return_items
    WHERE sale_item_id = v_sale_line.id;

    IF v_already_ret + v_qty > v_sale_line.quantity THEN
      RAISE EXCEPTION 'Quantité retournée supérieure au disponible pour "%" (disponible : %, demandé : %)',
        COALESCE(v_sale_line.description, v_sale_line.product_id::TEXT),
        (v_sale_line.quantity - v_already_ret),
        v_qty;
    END IF;

    -- Prix unitaire effectif après éventuelle remise de ligne
    v_eff_unit_price := ROUND(
      v_sale_line.unit_price * (1 - COALESCE(v_sale_line.discount_rate, 0) / 100),
      3
    );
    v_line_subtotal := ROUND(v_qty * v_eff_unit_price, 3);

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_sale_line.product_id
      AND store_id = p_store_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produit introuvable : %', v_sale_line.product_id;
    END IF;

    v_qty_before := v_product.quantity;
    v_unit_cost  := COALESCE(v_sale_line.unit_cost, v_product.purchase_price);

    -- Réintégration du stock produit
    UPDATE public.products
    SET quantity   = quantity + v_qty,
        updated_at = NOW()
    WHERE id = v_product.id;

    -- Journalisation dans stock_movements (return_in)
    INSERT INTO public.stock_movements (
      store_id, product_id, movement_type, quantity,
      quantity_before, quantity_after, reference_type, reference_id,
      unit_cost, note, performed_by
    ) VALUES (
      p_store_id, v_product.id, 'return_in'::public.stock_movement_type, v_qty,
      v_qty_before, v_qty_before + v_qty, 'sale_return', v_return_id,
      v_unit_cost, COALESCE(p_reason, 'Retour vente ' || v_sale.sale_number), auth.uid()
    );

    -- Enregistrement de la ligne de retour
    INSERT INTO public.sale_return_items (
      return_id, store_id, sale_item_id, product_id,
      quantity, unit_price, subtotal
    ) VALUES (
      v_return_id, p_store_id, v_sale_line.id, v_product.id,
      v_qty, v_eff_unit_price, v_line_subtotal
    );

    v_total_return := v_total_return + v_line_subtotal;
  END LOOP;

  -- Mise à jour du montant total du retour
  UPDATE public.sale_returns
  SET total_amount = v_total_return
  WHERE id = v_return_id;

  -- Mise à jour du solde client si la vente est liée à un client
  IF v_sale.customer_id IS NOT NULL THEN
    IF COALESCE(p_refund_method, 'cash'::public.payment_method) = 'credit'::public.payment_method THEN
      -- L'avoir / crédit client diminue le total d'achats (donc réduit credit_balance ou crée un avoir)
      UPDATE public.customers
      SET total_purchases     = GREATEST(total_purchases - v_total_return, 0),
          last_transaction_at = NOW(),
          updated_at          = NOW()
      WHERE id = v_sale.customer_id;
    ELSE
      -- Remboursement direct (espèces/carte/etc.) : diminue achats ET encaissements à parts égales
      UPDATE public.customers
      SET total_purchases     = GREATEST(total_purchases - v_total_return, 0),
          total_paid          = GREATEST(total_paid - v_total_return, 0),
          last_transaction_at = NOW(),
          updated_at          = NOW()
      WHERE id = v_sale.customer_id;
    END IF;
  END IF;

  -- Si la facture était impayée/partielle et que le cumul payé + retourné couvre le total, marquer la facture soldée
  SELECT COALESCE(SUM(total_amount), 0)
  INTO v_total_returned
  FROM public.sale_returns
  WHERE sale_id = p_sale_id;

  IF v_sale.payment_status <> 'paid'::public.payment_status
     AND (v_sale.amount_paid + v_total_returned) >= v_sale.total_amount THEN
    UPDATE public.sales
    SET payment_status = 'paid'::public.payment_status,
        updated_at     = NOW()
    WHERE id = p_sale_id;
  END IF;

  RETURN jsonb_build_object(
    'success',       TRUE,
    'return_id',     v_return_id,
    'return_number', v_return_number,
    'total_amount',  v_total_return
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', FALSE, 'error', SQLERRM);
END;
$$;

GRANT SELECT ON public.sale_returns, public.sale_return_items TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.sale_return_number_seq TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_sale_return(UUID, UUID, JSONB, public.payment_method, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
