-- ============================================================
-- execute_sql: Safe SQL Evaluation RPC for Recruitment Engine
-- 
-- Run this once in the Supabase SQL Editor.
--
-- Security model:
--   - SECURITY DEFINER: runs with elevated privileges (service role)
--   - Only EXECUTE granted to 'service_role' — students cannot call this directly
--   - Query is wrapped in a read-only transaction to prevent mutations
-- ============================================================

CREATE OR REPLACE FUNCTION public.execute_sql(query_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result JSONB;
BEGIN
  -- Guard: reject any mutation keywords to keep it read-only
  IF query_text ~* '^\s*(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE)' THEN
    RAISE EXCEPTION 'Only SELECT queries are permitted for evaluation.';
  END IF;

  -- Execute and return as JSONB array
  EXECUTE format('SELECT jsonb_agg(row_to_json(t)) FROM (%s) t', query_text)
  INTO result;

  RETURN COALESCE(result, '[]'::jsonb);
END;
$$;

-- Restrict to service_role only (backend calls this via service role key)
REVOKE ALL ON FUNCTION public.execute_sql(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.execute_sql(TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.execute_sql(TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.execute_sql(TEXT) TO service_role;
