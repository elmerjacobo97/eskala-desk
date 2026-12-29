-- Prototypes (Phase 1): per-project self-contained HTML prototypes with manifest metadata,
-- owner RLS, 512 KB HTML size limit, and private realtime broadcasts.

CREATE TABLE IF NOT EXISTS public.prototypes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.dev_board_projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 200),
  version TEXT NOT NULL DEFAULT 'v0.1' CHECK (char_length(trim(version)) BETWEEN 1 AND 32),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved')),
  html TEXT NOT NULL CHECK (octet_length(html) BETWEEN 1 AND 524288),
  manifest JSONB NOT NULL CHECK (jsonb_typeof(manifest) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prototypes_user_id_project_id_updated_idx
  ON public.prototypes (user_id, project_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS prototypes_user_id_status_updated_idx
  ON public.prototypes (user_id, status, updated_at DESC);

DROP TRIGGER IF EXISTS prototypes_updated_at ON public.prototypes;
CREATE TRIGGER prototypes_updated_at
  BEFORE UPDATE ON public.prototypes
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();

DROP TRIGGER IF EXISTS prototypes_prevent_user_change ON public.prototypes;
CREATE TRIGGER prototypes_prevent_user_change
  BEFORE UPDATE ON public.prototypes
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

ALTER TABLE public.prototypes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prototypes_select_own ON public.prototypes;
DROP POLICY IF EXISTS prototypes_insert_own ON public.prototypes;
DROP POLICY IF EXISTS prototypes_update_own ON public.prototypes;
DROP POLICY IF EXISTS prototypes_delete_own ON public.prototypes;

CREATE POLICY prototypes_select_own ON public.prototypes
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY prototypes_insert_own ON public.prototypes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.dev_board_projects p
      WHERE p.id = project_id
        AND p.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY prototypes_update_own ON public.prototypes
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.dev_board_projects p
      WHERE p.id = project_id
        AND p.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY prototypes_delete_own ON public.prototypes
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.prototypes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prototypes TO authenticated;

-- Realtime: broadcasts metadata-only prototype changes (never HTML) to `prototypes:<user_id>`.
CREATE OR REPLACE FUNCTION public.publish_prototype_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_row public.prototypes%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD;
  ELSE
    v_row := NEW;
  END IF;

  PERFORM realtime.send(
    jsonb_build_object(
      'action', lower(TG_OP),
      'prototype', jsonb_build_object(
        'id', v_row.id,
        'project_id', v_row.project_id,
        'title', v_row.title,
        'version', v_row.version,
        'status', v_row.status,
        'updated_at', v_row.updated_at
      )
    ),
    'prototypes:prototype',
    'prototypes:' || v_row.user_id::text,
    true
  );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_prototype_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prototypes_realtime ON public.prototypes;
CREATE TRIGGER prototypes_realtime
  AFTER INSERT OR UPDATE OR DELETE ON public.prototypes
  FOR EACH ROW EXECUTE FUNCTION public.publish_prototype_change();

DROP POLICY IF EXISTS prototypes_messages_subscribe_own ON realtime.messages;
CREATE POLICY prototypes_messages_subscribe_own
  ON realtime.messages FOR SELECT
  TO authenticated
  USING (realtime.topic() = 'prototypes:' || (SELECT auth.uid())::text);
