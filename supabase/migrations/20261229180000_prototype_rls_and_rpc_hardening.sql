-- Prototypes security hardening: prevent cross-tenant comment reassignment on UPDATE,
-- enforce immutable prototype_id/pin_number on prototype_comments, filter shared comments
-- by prototype owner, and validate shared comment device/screen/state against manifest.

CREATE OR REPLACE FUNCTION public.prevent_prototype_comment_immutable_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.prototype_id IS DISTINCT FROM OLD.prototype_id THEN
    RAISE EXCEPTION 'prototype_id cannot be changed.';
  END IF;
  IF NEW.pin_number IS DISTINCT FROM OLD.pin_number THEN
    RAISE EXCEPTION 'pin_number cannot be changed.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_prototype_comment_immutable_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prototype_comments_prevent_immutable_change ON public.prototype_comments;
CREATE TRIGGER prototype_comments_prevent_immutable_change
  BEFORE UPDATE ON public.prototype_comments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_prototype_comment_immutable_change();

DROP POLICY IF EXISTS prototype_comments_update_own ON public.prototype_comments;
CREATE POLICY prototype_comments_update_own ON public.prototype_comments
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.prototypes p
      WHERE p.id = prototype_id
        AND p.user_id = (SELECT auth.uid())
    )
  );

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
    pr.user_id,
    pr.title,
    pr.version,
    pr.status,
    pr.html,
    pr.manifest,
    pr.text_overrides,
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
    WHERE c.prototype_id = v_proto.id
      AND c.user_id = v_proto.user_id;
  END IF;

  RETURN jsonb_build_object(
    'id', v_proto.id,
    'title', v_proto.title,
    'version', v_proto.version,
    'status', v_proto.status,
    'html', v_proto.html,
    'manifest', v_proto.manifest,
    'textOverrides', v_proto.text_overrides,
    'projectName', v_proto.project_name,
    'updatedAt', v_proto.updated_at,
    'commentsEnabled', v_proto.comments_enabled,
    'comments', v_comments
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_shared_prototype(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_prototype(TEXT) TO anon, authenticated;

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

  SELECT pr.id, pr.user_id, pr.comments_enabled, pr.manifest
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

  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(COALESCE(v_proto.manifest->'devices', '[]'::jsonb)) AS d
    WHERE d = v_device
  ) THEN
    RAISE EXCEPTION 'Device is not declared in this prototype.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(v_proto.manifest->'screens', '[]'::jsonb)) AS s,
         jsonb_array_elements(COALESCE(s->'states', '[]'::jsonb)) AS st
    WHERE s->>'id' = v_screen
      AND st->>'id' = v_state
  ) THEN
    RAISE EXCEPTION 'Screen or state does not exist in this prototype.';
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
