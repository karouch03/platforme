-- ============================================================================
-- MIGRATION 007 : Fonctions RPC Transactionnelles & Atomiques (SECURITY DEFINER)
-- ============================================================================

-- 0. Sécuriser la présence des ENUMs utilisés par les fonctions RPC
DO $$ BEGIN
  CREATE TYPE public.stock_movement_type AS ENUM (
    'purchase_in', 'sale_out', 'adjustment_in', 'adjustment_out',
    'return_in', 'return_out', 'initial'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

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
  CREATE TYPE public.notification_type AS ENUM (
    'low_stock', 'out_of_stock', 'invoice_due', 'payment_received',
    'new_member', 'subscription_expiry', 'system'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.ai_action_type AS ENUM (
    'stock_adjustment', 'price_update', 'expense_create',
    'purchase_invoice_create', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.ai_draft_status AS ENUM (
    'pending', 'confirmed', 'rejected', 'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC 1 : check_low_stock_alerts
-- Génère des notifications bilingues (AR/FR) de stock bas / rupture (anti-doublon 24h)
-- ════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.check_low_stock_alerts(p_store_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product    public.products%ROWTYPE;
  v_notif_type public.notification_type;
BEGIN
  IF NOT public.is_store_member(p_store_id) AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Droits insuffisants pour vérifier les alertes de stock';
  END IF;

  FOR v_product IN
    SELECT *
    FROM public.products
    WHERE store_id = p_store_id
      AND is_active = TRUE
      AND quantity <= low_stock_alert
  LOOP
    v_notif_type := CASE
      WHEN v_product.quantity <= 0 THEN 'out_of_stock'::public.notification_type
      ELSE 'low_stock'::public.notification_type
    END;

    IF NOT EXISTS (
      SELECT 1
      FROM public.notifications
      WHERE store_id = p_store_id
        AND type = v_notif_type
        AND reference_type = 'product'
        AND reference_id = v_product.id
        AND created_at > NOW() - INTERVAL '24 hours'
    ) THEN
      INSERT INTO public.notifications (
        store_id, type, title, title_ar, message, message_ar, reference_type, reference_id
      ) VALUES (
        p_store_id,
        v_notif_type,
        CASE v_notif_type WHEN 'out_of_stock' THEN 'Rupture de stock' ELSE 'Stock bas' END,
        CASE v_notif_type WHEN 'out_of_stock' THEN 'نفاد المخزون' ELSE 'مخزون منخفض' END,
        'Le produit "' || v_product.name || '" a un stock de ' || v_product.quantity::TEXT,
        'المنتج "' || COALESCE(v_product.name_ar, v_product.name) || '" له مخزون ' || v_product.quantity::TEXT,
        'product',
        v_product.id
      );
    END IF;
  END LOOP;
END;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC 2 : adjust_stock_manual
-- Ajustement manuel sécurisé du stock + écriture dans stock_movements
-- ════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.adjust_stock_manual(
  p_store_id   UUID,
  p_product_id UUID,
  p_quantity   NUMERIC(12,3),
  p_note       TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before NUMERIC(12,3);
  v_mvt    public.stock_movement_type;
BEGIN
  IF NOT public.has_store_role(p_store_id, 'manager') AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Droits insuffisants pour ajuster le stock';
  END IF;

  IF p_quantity IS NULL OR p_quantity = 0 THEN
    RAISE EXCEPTION 'La quantité d''ajustement doit être non nulle';
  END IF;

  SELECT quantity INTO v_before
  FROM public.products
  WHERE id = p_product_id AND store_id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produit introuvable dans cette boutique';
  END IF;

  IF v_before + p_quantity < 0 THEN
    RAISE EXCEPTION 'Stock insuffisant pour cet ajustement (disponible : %)', v_before;
  END IF;

  v_mvt := CASE
    WHEN p_quantity > 0 THEN 'adjustment_in'::public.stock_movement_type
    ELSE 'adjustment_out'::public.stock_movement_type
  END;

  UPDATE public.products
  SET quantity   = quantity + p_quantity,
      updated_at = NOW()
  WHERE id = p_product_id;

  INSERT INTO public.stock_movements (
    store_id, product_id, movement_type, quantity,
    quantity_before, quantity_after, reference_type, note, performed_by
  ) VALUES (
    p_store_id, p_product_id, v_mvt, ABS(p_quantity),
    v_before, v_before + p_quantity, 'adjustment', p_note, auth.uid()
  );

  PERFORM public.check_low_stock_alerts(p_store_id);
END;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC 3 : validate_purchase_invoice
-- Valide une facture d'achat : stock + mouvement d'entrée + solde fournisseur
-- ════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.validate_purchase_invoice(p_invoice_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice      public.purchase_invoices%ROWTYPE;
  v_line         public.purchase_invoice_lines%ROWTYPE;
  v_product      public.products%ROWTYPE;
  v_qty_before   NUMERIC(12,3);
  v_applied_paid NUMERIC(12,3);
  v_final_paid   NUMERIC(12,3);
  v_payment_id   UUID;
BEGIN
  SELECT * INTO v_invoice
  FROM public.purchase_invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Facture introuvable : %', p_invoice_id;
  END IF;

  IF v_invoice.is_validated THEN
    RAISE EXCEPTION 'La facture % est déjà validée', p_invoice_id;
  END IF;

  IF NOT public.has_store_role(v_invoice.store_id, 'manager') AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Droits insuffisants pour valider cette facture';
  END IF;

  -- Calculer le sous-total et le total depuis les lignes
  SELECT COALESCE(SUM(line_total), 0)
  INTO v_invoice.subtotal
  FROM public.purchase_invoice_lines
  WHERE purchase_invoice_id = p_invoice_id;

  v_invoice.total_amount := GREATEST(
    v_invoice.subtotal - COALESCE(v_invoice.discount_amount, 0) + COALESCE(v_invoice.tax_amount, 0),
    0
  );

  -- Montant déjà imputé sur cette facture via supplier_payment_lines
  SELECT COALESCE(SUM(amount_applied), 0)
  INTO v_applied_paid
  FROM public.supplier_payment_lines
  WHERE purchase_invoice_id = p_invoice_id;

  v_final_paid := GREATEST(v_applied_paid, COALESCE(v_invoice.amount_paid, 0));

  -- Mettre à jour le stock pour chaque ligne liée à un produit
  FOR v_line IN
    SELECT *
    FROM public.purchase_invoice_lines
    WHERE purchase_invoice_id = p_invoice_id
    ORDER BY sort_order, created_at
  LOOP
    IF v_line.product_id IS NULL THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_line.product_id AND store_id = v_invoice.store_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produit % introuvable dans cette boutique', v_line.product_id;
    END IF;

    v_qty_before := v_product.quantity;

    UPDATE public.products
    SET quantity       = quantity + v_line.quantity,
        purchase_price = CASE WHEN v_line.update_product_cost THEN v_line.unit_price ELSE purchase_price END,
        updated_at     = NOW()
    WHERE id = v_line.product_id;

    INSERT INTO public.stock_movements (
      store_id, product_id, movement_type, quantity,
      quantity_before, quantity_after, reference_type, reference_id,
      unit_cost, performed_by
    ) VALUES (
      v_invoice.store_id, v_line.product_id, 'purchase_in', v_line.quantity,
      v_qty_before, v_qty_before + v_line.quantity,
      'purchase_invoice', p_invoice_id,
      v_line.unit_price, auth.uid()
    );
  END LOOP;

  -- Mettre à jour le solde fournisseur et tracer l'avance éventuelle
  IF v_invoice.supplier_id IS NOT NULL THEN
    IF v_applied_paid = 0 AND v_final_paid > 0 THEN
      v_payment_id := gen_random_uuid();

      INSERT INTO public.supplier_payments (
        id, store_id, supplier_id, amount, payment_method, payment_date, notes, created_by
      ) VALUES (
        v_payment_id, v_invoice.store_id, v_invoice.supplier_id,
        v_final_paid, 'cash', v_invoice.invoice_date,
        'Règlement à la validation de la facture ' || COALESCE(v_invoice.invoice_number, p_invoice_id::TEXT),
        auth.uid()
      );

      INSERT INTO public.supplier_payment_lines (
        supplier_payment_id, purchase_invoice_id, amount_applied
      ) VALUES (
        v_payment_id, p_invoice_id, LEAST(v_final_paid, v_invoice.total_amount)
      );

      UPDATE public.suppliers
      SET total_purchases = total_purchases + v_invoice.total_amount,
          total_paid      = total_paid + v_final_paid,
          updated_at      = NOW()
      WHERE id = v_invoice.supplier_id;
    ELSE
      UPDATE public.suppliers
      SET total_purchases = total_purchases + v_invoice.total_amount,
          updated_at      = NOW()
      WHERE id = v_invoice.supplier_id;
    END IF;
  END IF;

  -- Marquer la facture comme validée
  UPDATE public.purchase_invoices
  SET is_validated   = TRUE,
      validated_at   = NOW(),
      validated_by   = auth.uid(),
      subtotal       = v_invoice.subtotal,
      total_amount   = v_invoice.total_amount,
      amount_paid    = v_final_paid,
      payment_status = CASE
        WHEN v_final_paid >= v_invoice.total_amount AND v_invoice.total_amount > 0 THEN 'paid'::public.payment_status
        WHEN v_final_paid > 0 THEN 'partial'::public.payment_status
        ELSE 'unpaid'::public.payment_status
      END,
      updated_at     = NOW()
  WHERE id = p_invoice_id;

  PERFORM public.check_low_stock_alerts(v_invoice.store_id);

  RETURN jsonb_build_object(
    'success', TRUE,
    'invoice_id', p_invoice_id,
    'total_amount', v_invoice.total_amount,
    'validated_at', NOW()
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', FALSE, 'error', SQLERRM);
END;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC 4 : process_sale
-- Valide une vente / POS : déduction stock + mouvement sortie + solde client
-- ════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.process_sale(
  p_store_id    UUID,
  p_customer_id UUID,
  p_lines       JSONB,
  p_payments    JSONB,
  p_discount    NUMERIC(12,3) DEFAULT 0,
  p_tax         NUMERIC(12,3) DEFAULT 0,
  p_notes       TEXT          DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale_id      UUID := gen_random_uuid();
  v_sale_number  TEXT;
  v_prefix       TEXT;
  v_next_num     INTEGER;
  v_subtotal     NUMERIC(12,3) := 0;
  v_total        NUMERIC(12,3) := 0;
  v_total_paid   NUMERIC(12,3) := 0;
  v_line         JSONB;
  v_payment      JSONB;
  v_product      public.products%ROWTYPE;
  v_qty          NUMERIC(12,3);
  v_unit_price   NUMERIC(12,3);
  v_unit_cost    NUMERIC(12,3);
  v_disc_rate    NUMERIC(5,2);
  v_qty_before   NUMERIC(12,3);
  v_line_total   NUMERIC(12,3);
  v_method       public.payment_method;
  v_pay_amount   NUMERIC(12,3);
  v_idx          INTEGER := 0;
BEGIN
  IF NOT public.has_store_role(p_store_id, 'cashier') AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Droits insuffisants pour enregistrer une vente';
  END IF;

  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
    RAISE EXCEPTION 'La vente doit contenir au moins un article';
  END IF;

  IF p_customer_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.customers WHERE id = p_customer_id AND store_id = p_store_id
    ) THEN
      RAISE EXCEPTION 'Client introuvable dans cette boutique';
    END IF;
  END IF;

  -- Garantir l'existence de store_settings et incrémenter le compteur
  INSERT INTO public.store_settings (store_id)
  VALUES (p_store_id)
  ON CONFLICT (store_id) DO NOTHING;

  UPDATE public.store_settings
  SET next_invoice_number = next_invoice_number + 1,
      updated_at          = NOW()
  WHERE store_id = p_store_id
  RETURNING next_invoice_number - 1, COALESCE(NULLIF(invoice_prefix, ''), 'VTE')
  INTO v_next_num, v_prefix;

  v_sale_number := v_prefix || '-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(v_next_num::TEXT, 5, '0');

  -- Calcul du sous-total
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    v_qty        := (v_line->>'quantity')::NUMERIC(12,3);
    v_unit_price := (v_line->>'unit_price')::NUMERIC(12,3);
    v_disc_rate  := COALESCE((v_line->>'discount_rate')::NUMERIC(5,2), 0);

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantité invalide dans les lignes de vente';
    END IF;

    v_line_total := v_qty * v_unit_price * (1 - v_disc_rate / 100);
    v_subtotal   := v_subtotal + v_line_total;
  END LOOP;

  v_total := GREATEST(v_subtotal - COALESCE(p_discount, 0) + COALESCE(p_tax, 0), 0);

  -- Calcul du montant effectivement encaissé (le mode 'credit' reste en solde dû)
  IF p_payments IS NOT NULL AND jsonb_typeof(p_payments) = 'array' THEN
    FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments)
    LOOP
      v_method     := (v_payment->>'payment_method')::public.payment_method;
      v_pay_amount := COALESCE((v_payment->>'amount')::NUMERIC(12,3), 0);
      IF v_method <> 'credit'::public.payment_method AND v_pay_amount > 0 THEN
        v_total_paid := v_total_paid + v_pay_amount;
      END IF;
    END LOOP;
  END IF;

  IF v_total_paid < v_total AND p_customer_id IS NULL THEN
    -- Vente à crédit / partielle autorisée avec client lié (sinon avertissement via exception métier si besoin)
    NULL;
  END IF;

  INSERT INTO public.sales (
    id, store_id, customer_id, sale_number, sale_date, source,
    subtotal, discount_amount, tax_amount, total_amount, amount_paid,
    payment_status, notes, created_by
  ) VALUES (
    v_sale_id, p_store_id, p_customer_id, v_sale_number, NOW(), 'pos',
    v_subtotal, COALESCE(p_discount, 0), COALESCE(p_tax, 0), v_total, LEAST(v_total_paid, v_total),
    CASE
      WHEN v_total_paid >= v_total THEN 'paid'::public.payment_status
      WHEN v_total_paid > 0        THEN 'partial'::public.payment_status
      ELSE 'unpaid'::public.payment_status
    END,
    p_notes, auth.uid()
  );

  -- Lignes + déduction stock + mouvements
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    v_idx        := v_idx + 1;
    v_qty        := (v_line->>'quantity')::NUMERIC(12,3);
    v_unit_price := (v_line->>'unit_price')::NUMERIC(12,3);
    v_disc_rate  := COALESCE((v_line->>'discount_rate')::NUMERIC(5,2), 0);

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_line->>'product_id')::UUID
      AND store_id = p_store_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produit introuvable : %', v_line->>'product_id';
    END IF;

    IF v_product.quantity < v_qty THEN
      RAISE EXCEPTION 'Stock insuffisant pour % (disponible : %, demandé : %)',
        v_product.name, v_product.quantity, v_qty;
    END IF;

    v_qty_before := v_product.quantity;
    v_unit_cost  := COALESCE((v_line->>'unit_cost')::NUMERIC(12,3), v_product.purchase_price);

    INSERT INTO public.sale_lines (
      sale_id, store_id, product_id, description,
      quantity, unit_price, unit_cost, discount_rate, sort_order
    ) VALUES (
      v_sale_id, p_store_id, v_product.id, v_product.name,
      v_qty, v_unit_price, v_unit_cost, v_disc_rate, v_idx
    );

    UPDATE public.products
    SET quantity   = quantity - v_qty,
        updated_at = NOW()
    WHERE id = v_product.id;

    INSERT INTO public.stock_movements (
      store_id, product_id, movement_type, quantity,
      quantity_before, quantity_after, reference_type, reference_id,
      unit_cost, performed_by
    ) VALUES (
      p_store_id, v_product.id, 'sale_out', v_qty,
      v_qty_before, v_qty_before - v_qty, 'sale', v_sale_id,
      v_unit_cost, auth.uid()
    );
  END LOOP;

  -- Paiements associés à la vente
  IF p_payments IS NOT NULL AND jsonb_typeof(p_payments) = 'array' THEN
    FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments)
    LOOP
      v_method     := (v_payment->>'payment_method')::public.payment_method;
      v_pay_amount := COALESCE((v_payment->>'amount')::NUMERIC(12,3), 0);
      IF v_pay_amount > 0 THEN
        INSERT INTO public.sale_payments (
          sale_id, store_id, amount, payment_method, reference, created_by
        ) VALUES (
          v_sale_id, p_store_id, v_pay_amount, v_method,
          v_payment->>'reference', auth.uid()
        );
      END IF;
    END LOOP;
  END IF;

  -- Mise à jour du solde client (si client renseigné)
  IF p_customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET total_purchases     = total_purchases + v_total,
        total_paid          = total_paid + LEAST(v_total_paid, v_total),
        last_transaction_at = NOW(),
        updated_at          = NOW()
    WHERE id = p_customer_id;
  END IF;

  PERFORM public.check_low_stock_alerts(p_store_id);

  RETURN jsonb_build_object(
    'success',     TRUE,
    'sale_id',     v_sale_id,
    'sale_number', v_sale_number,
    'total',       v_total,
    'amount_paid', LEAST(v_total_paid, v_total),
    'amount_due',  GREATEST(v_total - v_total_paid, 0)
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', FALSE, 'error', SQLERRM);
END;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC 5 : record_supplier_payment
-- Enregistre un paiement fournisseur + imputation sur factures + mise à jour solde
-- ════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.record_supplier_payment(
  p_store_id    UUID,
  p_supplier_id UUID,
  p_amount      NUMERIC(12,3),
  p_method      public.payment_method,
  p_date        DATE   DEFAULT CURRENT_DATE,
  p_reference   TEXT   DEFAULT NULL,
  p_invoice_ids UUID[] DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment_id UUID := gen_random_uuid();
  v_invoice_id UUID;
  v_remaining  NUMERIC(12,3) := p_amount;
  v_to_apply   NUMERIC(12,3);
  v_invoice    public.purchase_invoices%ROWTYPE;
BEGIN
  IF NOT public.has_store_role(p_store_id, 'manager') AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Droits insuffisants pour enregistrer un paiement fournisseur';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Le montant du paiement doit être supérieur à 0';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.suppliers WHERE id = p_supplier_id AND store_id = p_store_id
  ) THEN
    RAISE EXCEPTION 'Fournisseur introuvable dans cette boutique';
  END IF;

  INSERT INTO public.supplier_payments (
    id, store_id, supplier_id, amount, payment_method, payment_date, reference, created_by
  ) VALUES (
    v_payment_id, p_store_id, p_supplier_id, p_amount, p_method, COALESCE(p_date, CURRENT_DATE), p_reference, auth.uid()
  );

  IF p_invoice_ids IS NOT NULL AND array_length(p_invoice_ids, 1) > 0 THEN
    FOREACH v_invoice_id IN ARRAY p_invoice_ids
    LOOP
      EXIT WHEN v_remaining <= 0;

      SELECT * INTO v_invoice
      FROM public.purchase_invoices
      WHERE id = v_invoice_id
        AND store_id = p_store_id
        AND supplier_id = p_supplier_id
        AND amount_due > 0
      FOR UPDATE;

      IF FOUND THEN
        v_to_apply := LEAST(v_remaining, v_invoice.amount_due);

        INSERT INTO public.supplier_payment_lines (
          supplier_payment_id, purchase_invoice_id, amount_applied
        ) VALUES (
          v_payment_id, v_invoice_id, v_to_apply
        );

        UPDATE public.purchase_invoices
        SET amount_paid    = amount_paid + v_to_apply,
            payment_status = CASE
              WHEN amount_paid + v_to_apply >= total_amount THEN 'paid'::public.payment_status
              ELSE 'partial'::public.payment_status
            END,
            updated_at     = NOW()
        WHERE id = v_invoice_id;

        v_remaining := v_remaining - v_to_apply;
      END IF;
    END LOOP;
  ELSE
    -- Imputation automatique sur les plus anciennes factures ouvertes du fournisseur
    FOR v_invoice IN
      SELECT *
      FROM public.purchase_invoices
      WHERE store_id = p_store_id
        AND supplier_id = p_supplier_id
        AND is_validated = TRUE
        AND amount_due > 0
      ORDER BY invoice_date ASC, created_at ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_remaining <= 0;
      v_to_apply := LEAST(v_remaining, v_invoice.amount_due);

      INSERT INTO public.supplier_payment_lines (
        supplier_payment_id, purchase_invoice_id, amount_applied
      ) VALUES (
        v_payment_id, v_invoice.id, v_to_apply
      );

      UPDATE public.purchase_invoices
      SET amount_paid    = amount_paid + v_to_apply,
          payment_status = CASE
            WHEN amount_paid + v_to_apply >= total_amount THEN 'paid'::public.payment_status
            ELSE 'partial'::public.payment_status
          END,
          updated_at     = NOW()
      WHERE id = v_invoice.id;

      v_remaining := v_remaining - v_to_apply;
    END LOOP;
  END IF;

  UPDATE public.suppliers
  SET total_paid = total_paid + p_amount,
      updated_at = NOW()
  WHERE id = p_supplier_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'payment_id', v_payment_id,
    'applied', p_amount - v_remaining,
    'unallocated', v_remaining
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', FALSE, 'error', SQLERRM);
END;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC 6 : confirm_ai_draft_action
-- Exécute un brouillon IA uniquement après revue et confirmation explicite
-- ════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.confirm_ai_draft_action(p_draft_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_draft public.ai_draft_actions%ROWTYPE;
BEGIN
  SELECT * INTO v_draft
  FROM public.ai_draft_actions
  WHERE id = p_draft_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brouillon introuvable';
  END IF;

  IF v_draft.status <> 'pending'::public.ai_draft_status THEN
    RAISE EXCEPTION 'Ce brouillon a déjà été traité (statut : %)', v_draft.status;
  END IF;

  IF v_draft.expires_at < NOW() THEN
    UPDATE public.ai_draft_actions
    SET status = 'expired'::public.ai_draft_status
    WHERE id = p_draft_id;
    RAISE EXCEPTION 'Ce brouillon a expiré';
  END IF;

  IF NOT public.has_store_role(v_draft.store_id, 'manager') AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Droits insuffisants pour confirmer cette action IA';
  END IF;

  CASE v_draft.action_type
    WHEN 'stock_adjustment'::public.ai_action_type THEN
      PERFORM public.adjust_stock_manual(
        v_draft.store_id,
        (v_draft.payload->>'product_id')::UUID,
        (v_draft.payload->>'quantity')::NUMERIC(12,3),
        v_draft.payload->>'note'
      );
    ELSE
      RAISE EXCEPTION 'Type d''action IA non supporté : %', v_draft.action_type;
  END CASE;

  UPDATE public.ai_draft_actions
  SET status       = 'confirmed'::public.ai_draft_status,
      confirmed_by = auth.uid(),
      confirmed_at = NOW()
  WHERE id = p_draft_id;

  RETURN jsonb_build_object('success', TRUE, 'draft_id', p_draft_id);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', FALSE, 'error', SQLERRM);
END;
$$;

-- Permissions d'exécution API Supabase
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT EXECUTE ON FUNCTION public.check_low_stock_alerts(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_stock_manual(UUID, UUID, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_purchase_invoice(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_sale(UUID, UUID, JSONB, JSONB, NUMERIC, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_supplier_payment(UUID, UUID, NUMERIC, public.payment_method, DATE, TEXT, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_ai_draft_action(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
