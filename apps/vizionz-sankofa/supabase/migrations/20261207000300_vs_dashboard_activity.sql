-- Dashboard activity feed.
-- Depends on pilot-protection 0100 (vs_current_access_role). Do not run this on the
-- live database until that file has been applied. Run it after the housing form files.
--
-- Returns who did what and when. It does not return the old or new row, so a
-- read-only leadership account can see the feed without receiving record contents.

DO $$
BEGIN
  IF to_regprocedure('public.vs_current_access_role()') IS NULL THEN
    RAISE EXCEPTION 'The dashboard activity feed needs the pilot-protection role migration (0100) first. This file made no changes.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.vs_dashboard_activity(p_limit integer DEFAULT 12)
RETURNS TABLE (
  id uuid,
  actor_email text,
  action text,
  table_name text,
  record_id text,
  occurred_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF public.vs_current_access_role() IS NULL THEN
    RAISE EXCEPTION 'Not allowed to view activity' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
  SELECT l.id, l.actor_email, l.action, l.table_name, l.record_id, l.occurred_at
  FROM public.vs_audit_log l
  ORDER BY l.occurred_at DESC
  LIMIT least(greatest(coalesce(p_limit, 12), 1), 50);
END $$;

REVOKE ALL ON FUNCTION public.vs_dashboard_activity(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vs_dashboard_activity(integer) TO authenticated, service_role;
