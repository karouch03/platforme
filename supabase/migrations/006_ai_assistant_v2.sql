-- ============================================================================
-- MIGRATION 006 : Assistant IA V2 — Sessions & Brouillons sécurisés + RLS
-- ============================================================================

-- 1. Types ENUM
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

-- 2. Table : ai_sessions
CREATE TABLE IF NOT EXISTS public.ai_sessions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id   UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  title      TEXT,
  messages   JSONB NOT NULL DEFAULT '[]'::jsonb,
  context    JSONB NOT NULL DEFAULT '{}'::jsonb,

  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ai_sessions_store_idx ON public.ai_sessions(store_id);
CREATE INDEX IF NOT EXISTS ai_sessions_user_idx  ON public.ai_sessions(user_id);

DROP TRIGGER IF EXISTS ai_sessions_updated_at ON public.ai_sessions;
CREATE TRIGGER ai_sessions_updated_at
  BEFORE UPDATE ON public.ai_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Table : ai_draft_actions (aucune exécution sans confirmation explicite)
CREATE TABLE IF NOT EXISTS public.ai_draft_actions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        UUID NOT NULL REFERENCES public.ai_sessions(id) ON DELETE CASCADE,
  store_id          UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,

  action_type       public.ai_action_type NOT NULL,
  summary           TEXT NOT NULL,
  summary_ar        TEXT,
  payload           JSONB NOT NULL,

  status            public.ai_draft_status NOT NULL DEFAULT 'pending',

  confirmed_by      UUID REFERENCES auth.users(id),
  confirmed_at      TIMESTAMPTZ,
  rejected_by       UUID REFERENCES auth.users(id),
  rejected_at       TIMESTAMPTZ,
  rejection_note    TEXT,

  executed_ref_type TEXT,
  executed_ref_id   UUID,

  expires_at        TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ai_drafts_store_idx   ON public.ai_draft_actions(store_id);
CREATE INDEX IF NOT EXISTS ai_drafts_status_idx  ON public.ai_draft_actions(status);
CREATE INDEX IF NOT EXISTS ai_drafts_session_idx ON public.ai_draft_actions(session_id);

-- 4. RLS
ALTER TABLE public.ai_sessions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_draft_actions ENABLE ROW LEVEL SECURITY;

-- ai_sessions
DROP POLICY IF EXISTS "ai_sessions_own" ON public.ai_sessions;
CREATE POLICY "ai_sessions_own" ON public.ai_sessions
  FOR ALL
  USING (public.is_super_admin() OR (user_id = auth.uid() AND public.is_store_member(store_id)))
  WITH CHECK (public.is_super_admin() OR (user_id = auth.uid() AND public.is_store_member(store_id)));

-- ai_draft_actions (confirmation via RPC uniquement)
DROP POLICY IF EXISTS "ai_drafts_select" ON public.ai_draft_actions;
CREATE POLICY "ai_drafts_select" ON public.ai_draft_actions
  FOR SELECT USING (public.is_super_admin() OR public.is_store_member(store_id));

DROP POLICY IF EXISTS "ai_drafts_insert" ON public.ai_draft_actions;
CREATE POLICY "ai_drafts_insert" ON public.ai_draft_actions
  FOR INSERT WITH CHECK (
    public.is_super_admin()
    OR (
      public.is_store_member(store_id)
      AND EXISTS (
        SELECT 1 FROM public.ai_sessions s
        WHERE s.id = session_id
          AND s.store_id = ai_draft_actions.store_id
          AND s.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "ai_drafts_no_direct_confirm" ON public.ai_draft_actions;
CREATE POLICY "ai_drafts_no_direct_confirm" ON public.ai_draft_actions
  FOR UPDATE USING (FALSE);

NOTIFY pgrst, 'reload schema';
