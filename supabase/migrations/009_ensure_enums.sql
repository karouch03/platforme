-- ============================================================================
-- MIGRATION 009 : Création sécurisée (idempotente) de tous les types ENUM
-- À exécuter avant de relancer 004, 005, 006 ou 007 si un ENUM est manquant.
-- ============================================================================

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

DO $$ BEGIN
  CREATE TYPE public.stock_movement_type AS ENUM (
    'purchase_in',
    'sale_out',
    'adjustment_in',
    'adjustment_out',
    'return_in',
    'return_out',
    'initial'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM ('unpaid', 'partial', 'paid');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_method AS ENUM (
    'cash',
    'card',
    'bank_transfer',
    'check',
    'credit',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.sale_source AS ENUM ('pos', 'manual', 'import');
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

DO $$ BEGIN
  CREATE TYPE public.ai_action_type AS ENUM (
    'stock_adjustment',
    'price_update',
    'expense_create',
    'purchase_invoice_create',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.ai_draft_status AS ENUM (
    'pending',
    'confirmed',
    'rejected',
    'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';
