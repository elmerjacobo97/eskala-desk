-- Prototypes (Phase 2): read-only public share links (/s/proto/[token]),
-- pinned screen comments with stable pin numbers, and SECURITY DEFINER RPCs.

ALTER TABLE public.prototypes
  ADD COLUMN IF NOT EXISTS share_token TEXT NULL
    CHECK (share_token IS NULL OR char_length(share_token) BETWEEN 32 AND 64),
  ADD COLUMN IF NOT EXISTS shared_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS prototypes_share_token_unique_idx
  ON public.prototypes (share_token)
  WHERE share_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.prototype_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prototype_id UUID NOT NULL REFERENCES public.prototypes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  pin_number INTEGER NOT NULL CHECK (pin_number >= 1),
  author_name TEXT NOT NULL CHECK (char_length(trim(author_name)) BETWEEN 2 AND 80),
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 4000),
  screen_id TEXT NOT NULL CHECK (char_length(trim(screen_id)) BETWEEN 1 AND 64),
  state_id TEXT NOT NULL CHECK (char_length(trim(state_id)) BETWEEN 1 AND 64),
  device TEXT NOT NULL CHECK (device IN ('phone', 'tablet', 'desktop')),
  x_pct NUMERIC(5,2) NOT NULL CHECK (x_pct >= 0 AND x_pct <= 100),
  y_pct NUMERIC(5,2) NOT NULL CHECK (y_pct >= 0 AND y_pct <= 100),
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (prototype_id, pin_number)
);

CREATE INDEX IF NOT EXISTS prototype_comments_prototype_id_created_idx
  ON public.prototype_comments (prototype_id, created_at ASC);

CREATE INDEX IF NOT EXISTS prototype_comments_user_id_idx
  ON public.prototype_comments (user_id);

CREATE OR REPLACE FUNCTION public.assign_prototype_comment_pin_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM 1
  FROM public.prototypes p
  WHERE p.id = NEW.prototype_id
  FOR UPDATE;

  SELECT COALESCE(MAX(c.pin_number), 0) + 1
  INTO NEW.pin_number
  FROM public.prototype_comments c
  WHERE c.prototype_id = NEW.prototype_id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_prototype_comment_pin_number() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prototype_comments_assign_pin ON public.prototype_comments;
CREATE TRIGGER prototype_comments_assign_pin
  BEFORE INSERT ON public.prototype_comments
  FOR EACH ROW EXECUTE FUNCTION public.assign_prototype_comment_pin_number();

DROP TRIGGER IF EXISTS prototype_comments_prevent_user_change ON public.prototype_comments;
CREATE TRIGGER prototype_comments_prevent_user_change
  BEFORE UPDATE ON public.prototype_comments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

ALTER TABLE public.prototype_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prototype_comments_select_own ON public.prototype_comments;
DROP POLICY IF EXISTS prototype_comments_insert_own ON public.prototype_comments;
DROP POLICY IF EXISTS prototype_comments_update_own ON public.prototype_comments;
DROP POLICY IF EXISTS prototype_comments_delete_own ON public.prototype_comments;

CREATE POLICY prototype_comments_select_own ON public.prototype_comments
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY prototype_comments_insert_own ON public.prototype_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.prototypes p
      WHERE p.id = prototype_id
        AND p.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY prototype_comments_update_own ON public.prototype_comments
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY prototype_comments_delete_own ON public.prototype_comments
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.prototype_comments FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prototype_comments TO authenticated;

-- Public read-only RPC for /s/proto/[token]
CREATE OR REPLACE FUNCTION public.get_shared_prototype(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_proto RECORD;
  v_comments JSONB := '[]'::jsonb;
BEGIN
  IF p_token IS NULL OR char_length(trim(p_token)) < 32 THEN
    RETURN NULL;
  END IF;

  SELECT
    pr.id,
    pr.title,
    pr.version,
    pr.status,
    pr.html,
    pr.manifest,
    pr.comments_enabled,
    p.name AS project_name,
    pr.updated_at
  INTO v_proto
  FROM public.prototypes pr
  LEFT JOIN public.dev_board_projects p ON p.id = pr.project_id
  WHERE pr.share_token = p_token
    AND pr.shared_at IS NOT NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_proto.comments_enabled THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'pinNumber', c.pin_number,
          'authorName', c.author_name,
          'body', c.body,
          'screenId', c.screen_id,
          'stateId', c.state_id,
          'device', c.device,
          'xPct', c.x_pct::float8,
          'yPct', c.y_pct::float8,
          'resolvedAt', c.resolved_at,
          'createdAt', c.created_at
        )
        ORDER BY c.created_at ASC, c.pin_number ASC
      ),
      '[]'::jsonb
    )
    INTO v_comments
    FROM public.prototype_comments c
    WHERE c.prototype_id = v_proto.id;
  END IF;

  RETURN jsonb_build_object(
    'id', v_proto.id,
    'title', v_proto.title,
    'version', v_proto.version,
    'status', v_proto.status,
    'html', v_proto.html,
    'manifest', v_proto.manifest,
    'projectName', v_proto.project_name,
    'updatedAt', v_proto.updated_at,
    'commentsEnabled', v_proto.comments_enabled,
    'comments', v_comments
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_shared_prototype(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_prototype(TEXT) TO anon, authenticated;

-- Public comment RPC for /s/proto/[token]
CREATE OR REPLACE FUNCTION public.add_shared_prototype_comment(
  p_token TEXT,
  p_author_name TEXT,
  p_body TEXT,
  p_screen_id TEXT,
  p_state_id TEXT,
  p_device TEXT,
  p_x_pct NUMERIC,
  p_y_pct NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_proto RECORD;
  v_author TEXT;
  v_body TEXT;
  v_screen TEXT;
  v_state TEXT;
  v_device TEXT;
  v_comment RECORD;
BEGIN
  IF p_token IS NULL OR char_length(trim(p_token)) < 32 THEN
    RAISE EXCEPTION 'Shared prototype not found.';
  END IF;

  SELECT pr.id, pr.user_id, pr.comments_enabled
  INTO v_proto
  FROM public.prototypes pr
  WHERE pr.share_token = p_token
    AND pr.shared_at IS NOT NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shared prototype not found.';
  END IF;

  IF NOT v_proto.comments_enabled THEN
    RAISE EXCEPTION 'Comments are turned off for this prototype.';
  END IF;

  v_author := trim(COALESCE(p_author_name, ''));
  v_body := trim(COALESCE(p_body, ''));
  v_screen := trim(COALESCE(p_screen_id, ''));
  v_state := trim(COALESCE(p_state_id, ''));
  v_device := trim(COALESCE(p_device, ''));

  IF char_length(v_author) < 2 OR char_length(v_author) > 80 THEN
    RAISE EXCEPTION 'Author name must be between 2 and 80 characters.';
  END IF;

  IF char_length(v_body) < 1 OR char_length(v_body) > 4000 THEN
    RAISE EXCEPTION 'Comment body must be between 1 and 4000 characters.';
  END IF;

  IF char_length(v_screen) < 1 OR char_length(v_screen) > 64 THEN
    RAISE EXCEPTION 'Invalid screen id.';
  END IF;

  IF char_length(v_state) < 1 OR char_length(v_state) > 64 THEN
    RAISE EXCEPTION 'Invalid state id.';
  END IF;

  IF v_device NOT IN ('phone', 'tablet', 'desktop') THEN
    RAISE EXCEPTION 'Invalid device.';
  END IF;

  IF p_x_pct IS NULL OR p_x_pct < 0 OR p_x_pct > 100 OR p_y_pct IS NULL OR p_y_pct < 0 OR p_y_pct > 100 THEN
    RAISE EXCEPTION 'Comment coordinates must be between 0 and 100.';
  END IF;

  INSERT INTO public.prototype_comments
    (prototype_id, user_id, pin_number, author_name, body, screen_id, state_id, device, x_pct, y_pct)
  VALUES
    (v_proto.id, v_proto.user_id, 1, v_author, v_body, v_screen, v_state, v_device, round(p_x_pct, 2), round(p_y_pct, 2))
  RETURNING id, prototype_id, pin_number, author_name, body, screen_id, state_id, device, x_pct, y_pct, resolved_at, created_at
  INTO v_comment;

  RETURN jsonb_build_object(
    'id', v_comment.id,
    'prototypeId', v_comment.prototype_id,
    'pinNumber', v_comment.pin_number,
    'authorName', v_comment.author_name,
    'body', v_comment.body,
    'screenId', v_comment.screen_id,
    'stateId', v_comment.state_id,
    'device', v_comment.device,
    'xPct', v_comment.x_pct::float8,
    'yPct', v_comment.y_pct::float8,
    'resolvedAt', v_comment.resolved_at,
    'createdAt', v_comment.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.add_shared_prototype_comment(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_shared_prototype_comment(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC)
  TO anon, authenticated;

-- Realtime for prototype comments
CREATE OR REPLACE FUNCTION public.publish_prototype_comment_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_row public.prototype_comments%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD;
  ELSE
    v_row := NEW;
  END IF;

  PERFORM realtime.send(
    jsonb_build_object(
      'action', lower(TG_OP),
      'comment', jsonb_build_object(
        'id', v_row.id,
        'prototype_id', v_row.prototype_id,
        'pin_number', v_row.pin_number,
        'author_name', v_row.author_name,
        'body', left(v_row.body, 500),
        'screen_id', v_row.screen_id,
        'state_id', v_row.state_id,
        'device', v_row.device,
        'resolved_at', v_row.resolved_at,
        'created_at', v_row.created_at
      )
    ),
    'prototypes:comment',
    'prototypes:' || v_row.user_id::text,
    true
  );

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_prototype_comment_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prototype_comments_realtime ON public.prototype_comments;
CREATE TRIGGER prototype_comments_realtime
  AFTER INSERT OR UPDATE OR DELETE ON public.prototype_comments
  FOR EACH ROW EXECUTE FUNCTION public.publish_prototype_comment_change();
