-- Security audit 2026-11-06, finding 2 (medium):
-- Item history, data quality issues and notification history were readable with a
-- single global permission (history.view, quality.view, alerts.view) and no category
-- check, while cmdb_items itself is scoped by category. A category-limited role could
-- read names, IPs, notes, serials and credential usernames of records outside its
-- scope, and collect item ids for other calls. Rows tied to an item now also require
-- that item's category to be visible.

-- True when the caller's role has no category restrictions (superuser, or a role with
-- no rows in cmdb_user_category_access). Used for rows whose item no longer exists,
-- since their category can no longer be checked.
CREATE OR REPLACE FUNCTION public.cmdb_has_unscoped_category_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH active_cmdb_role AS (
    SELECT id, role FROM public.cmdb_user_roles
    WHERE user_id = auth.uid()
       OR (user_id IS NULL AND lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', '')))
    ORDER BY (user_id = auth.uid()) DESC
    LIMIT 1
  )
  SELECT EXISTS (SELECT 1 FROM active_cmdb_role)
    AND (
      EXISTS (SELECT 1 FROM active_cmdb_role WHERE role = 'superuser')
      OR NOT EXISTS (
        SELECT 1 FROM public.cmdb_user_category_access category_scope
        JOIN active_cmdb_role ON active_cmdb_role.id = category_scope.role_id
      )
    );
$function$;

-- Whether the caller may see data about this item: its category must be visible.
-- A missing or deleted item is visible only to roles without category restrictions.
CREATE OR REPLACE FUNCTION public.cmdb_can_view_item(p_item_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    (SELECT public.cmdb_can_view_category(items.category)
       FROM public.cmdb_items AS items
      WHERE items.id = p_item_id),
    public.cmdb_has_unscoped_category_access()
  );
$function$;

REVOKE ALL ON FUNCTION public.cmdb_has_unscoped_category_access() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cmdb_can_view_item(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cmdb_has_unscoped_category_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.cmdb_can_view_item(uuid) TO authenticated;

DROP POLICY IF EXISTS "Permitted users read item history" ON public.cmdb_item_history;
CREATE POLICY "Permitted users read item history"
  ON public.cmdb_item_history FOR SELECT TO authenticated
  USING (public.cmdb_has_permission('history.view') AND public.cmdb_can_view_item(item_id));

-- Quality issues without an item are client-level checks, not record data.
DROP POLICY IF EXISTS "Permitted users read quality issues" ON public.cmdb_data_quality_issues;
CREATE POLICY "Permitted users read quality issues"
  ON public.cmdb_data_quality_issues FOR SELECT TO authenticated
  USING (public.cmdb_has_permission('quality.view') AND (item_id IS NULL OR public.cmdb_can_view_item(item_id)));

DROP POLICY IF EXISTS "Permitted users read notification history" ON public.cmdb_expiration_notifications;
CREATE POLICY "Permitted users read notification history"
  ON public.cmdb_expiration_notifications FOR SELECT TO authenticated
  USING (public.cmdb_has_permission('alerts.view') AND public.cmdb_can_view_item(item_id));

DROP POLICY IF EXISTS "Permitted users read renewal notification history" ON public.cmdb_renewal_notifications;
CREATE POLICY "Permitted users read renewal notification history"
  ON public.cmdb_renewal_notifications FOR SELECT TO authenticated
  USING (public.cmdb_has_permission('alerts.view') AND public.cmdb_can_view_item(item_id));
