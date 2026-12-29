-- Prototypes (Phase 3): store editable copy overrides separately from original HTML
-- and include them in the read-only shared prototype RPC.

ALTER TABLE public.prototypes
  ADD COLUMN IF NOT EXISTS text_overrides JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(text_overrides) = 'object' AND octet_length(text_overrides::text) <= 65536);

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
    WHERE c.prototype_id = v_proto.id;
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
