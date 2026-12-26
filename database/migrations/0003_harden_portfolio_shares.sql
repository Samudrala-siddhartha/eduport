-- Harden the public portfolio read path.
--
-- Contract:
--   * _share_token must be exactly 64 lowercase hex characters (32 CSPRNG bytes).
--   * Only unrevoked links whose expiresAt parses as a timestamp after now() resolve.
--   * Only sections the owner enabled are returned.
--   * Evidence/projects require explicit visibleInPortfolio = true.
--   * Response never includes email, phone, file names, storage paths, external
--     URLs, sizes or any other private column.
--
-- No table grants are changed: anon still has no access to account tables. This
-- function is the only anonymous read path and it is SECURITY DEFINER with a
-- fixed search_path.

CREATE OR REPLACE FUNCTION public.get_shared_portfolio(_share_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
WITH matched AS (
  SELECT p.user_id, p.title, p.sections
  FROM public.portfolio AS p
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.share_links) = 'array' THEN p.share_links ELSE '[]'::jsonb END
  ) AS link(value)
  WHERE _share_token ~ '^[0-9a-f]{64}$'
    AND link.value->>'id' = _share_token
    AND link.value->>'revoked' IS DISTINCT FROM 'true'
    AND jsonb_typeof(link.value->'expiresAt') = 'string'
    -- Exactly the shape produced by Date#toISOString(), so the text comparison
    -- below orders correctly. Anything else is treated as expired.
    AND (link.value->>'expiresAt') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$'
    AND (link.value->>'expiresAt') > to_char(timezone('UTC', statement_timestamp()), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  LIMIT 1
)
SELECT jsonb_build_object(
  'title', COALESCE(NULLIF(m.title, ''), 'Student portfolio'),
  'fullName', COALESCE(NULLIF(profile.full_name, ''), 'EduPort student'),
  'headline', NULLIF(profile.headline, ''),
  'sections', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'type', section.value->>'type',
      'title', section.value->>'title',
      'content', CASE WHEN section.value->>'type' = 'about' THEN COALESCE(section.value->>'content', '') ELSE '' END,
      'items', CASE section.value->>'type'
        WHEN 'skills' THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('name', s.name, 'category', s.category, 'level', s.level) ORDER BY s.name), '[]'::jsonb)
          FROM public.skills AS s WHERE s.user_id = m.user_id
        )
        WHEN 'experience' THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('role', e.role, 'org', e.org, 'type', e.type, 'start', e.start_month, 'end', e.end_month, 'summary', e.summary) ORDER BY e.start_month DESC), '[]'::jsonb)
          FROM public.experience AS e WHERE e.user_id = m.user_id
        )
        WHEN 'education' THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('institution', e.institution, 'degree', e.degree, 'field', e.field, 'startYear', e.start_year, 'endYear', e.end_year) ORDER BY e.start_year DESC), '[]'::jsonb)
          FROM public.education AS e WHERE e.user_id = m.user_id
        )
        WHEN 'projects' THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('title', item.value->>'title', 'description', item.value->>'description', 'tags', COALESCE(item.value->'tags', '[]'::jsonb)) ORDER BY item.value->>'title'), '[]'::jsonb)
          FROM public.user_data AS d
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(d.data->'evidence') = 'array' THEN d.data->'evidence' ELSE '[]'::jsonb END
          ) AS item(value)
          WHERE d.user_id = m.user_id
            AND item.value->>'kind' = 'project'
            AND COALESCE((item.value->>'visibleInPortfolio')::boolean, false) = true
        )
        WHEN 'evidence' THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('title', item.value->>'title', 'kind', item.value->>'kind', 'description', item.value->>'description', 'tags', COALESCE(item.value->'tags', '[]'::jsonb)) ORDER BY item.value->>'title'), '[]'::jsonb)
          FROM public.user_data AS d
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(d.data->'evidence') = 'array' THEN d.data->'evidence' ELSE '[]'::jsonb END
          ) AS item(value)
          WHERE d.user_id = m.user_id
            AND COALESCE((item.value->>'visibleInPortfolio')::boolean, false) = true
        )
        ELSE '[]'::jsonb
      END
    ) ORDER BY section.ordinality), '[]'::jsonb)
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(m.sections) = 'array' THEN m.sections ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS section(value, ordinality)
    WHERE section.value->>'enabled' = 'true'
  )
)
FROM matched AS m
JOIN public.profiles AS profile ON profile.id = m.user_id;
$$;

REVOKE ALL ON FUNCTION public.get_shared_portfolio(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_portfolio(text) TO anon, authenticated;
