/*
  # Optimize cmdb_items read RLS (measured ~2.2s per 1000-row page)

  "Permitted users read items" called cmdb_can_view_category(category) once
  per row. That function re-resolved the caller's active role via its own
  CTE, then called cmdb_has_permission(), which re-resolved the role again
  via a second CTE. For a table with ~1500-2000 rows this re-derivation ran
  thousands of times per dashboard load.

  Fix: resolve the caller's view scope once per query instead of once per
  row. cmdb_has_permission(), cmdb_my_unscoped_item_access() and
  cmdb_my_viewable_item_categories() are each wrapped in `(select ...)` in
  the policy below; PostgreSQL evaluates a non-correlated `(select ...)`
  once per query (InitPlan) rather than once per row, regardless of how
  many rows the policy filters. Per-row cost drops to a plain array/boolean
  check with no function calls.

  Security semantics are unchanged from cmdb_can_view_category(category):
  - no records.view permission -> sees nothing
  - superuser, or a role with no cmdb_user_category_access rows -> sees
    every category ("unscoped")
  - otherwise -> sees only categories where can_view is true
*/

CREATE OR REPLACE FUNCTION public.cmdb_my_unscoped_item_access()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH active_cmdb_role AS (
    SELECT id, role
    FROM public.cmdb_user_roles
    WHERE user_id = auth.uid()
       OR (user_id IS NULL AND lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', '')))
    ORDER BY (user_id = auth.uid()) DESC
    LIMIT 1
  )
  SELECT
    EXISTS (SELECT 1 FROM active_cmdb_role WHERE role = 'superuser')
    OR NOT EXISTS (
      SELECT 1 FROM public.cmdb_user_category_access category_scope
      JOIN active_cmdb_role ON active_cmdb_role.id = category_scope.role_id
    );
$$;

CREATE OR REPLACE FUNCTION public.cmdb_my_viewable_item_categories()
RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH active_cmdb_role AS (
    SELECT id, role
    FROM public.cmdb_user_roles
    WHERE user_id = auth.uid()
       OR (user_id IS NULL AND lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', '')))
    ORDER BY (user_id = auth.uid()) DESC
    LIMIT 1
  )
  SELECT COALESCE(
    array_agg(category_scope.category),
    ARRAY[]::text[]
  )
  FROM public.cmdb_user_category_access category_scope
  JOIN active_cmdb_role ON active_cmdb_role.id = category_scope.role_id
  WHERE category_scope.can_view;
$$;

REVOKE ALL ON FUNCTION public.cmdb_my_unscoped_item_access() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cmdb_my_viewable_item_categories() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cmdb_my_unscoped_item_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.cmdb_my_viewable_item_categories() TO authenticated;

DROP POLICY IF EXISTS "Permitted users read items" ON public.cmdb_items;
CREATE POLICY "Permitted users read items" ON public.cmdb_items FOR SELECT TO authenticated
USING (
  (SELECT public.cmdb_has_permission('records.view'))
  AND (
    (SELECT public.cmdb_my_unscoped_item_access())
    OR category = ANY ((SELECT public.cmdb_my_viewable_item_categories())::text[])
  )
);
