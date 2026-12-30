/*
  # Optimize read RLS on tables scoped by item category (measured: ~2s for
  # 906 rows on cmdb_data_quality_issues)

  cmdb_item_history, cmdb_data_quality_issues, cmdb_expiration_notifications
  and cmdb_renewal_notifications all called cmdb_can_view_item(item_id) once
  per row. That function joined to cmdb_items to read the category, then
  called cmdb_can_view_category(), which re-resolved the caller's role via
  its own CTE and called cmdb_has_permission() (a second role re-derivation),
  same pattern already fixed on cmdb_items in 20261130_optimize_cmdb_items_read_rls.sql.

  Fix: reuse cmdb_my_unscoped_item_access() and
  cmdb_my_viewable_item_categories() (added by that same prior migration),
  each wrapped in `(select ...)` so PostgreSQL resolves them once per query
  instead of once per row. The per-row cost becomes a single indexed lookup
  of the item's category (cmdb_items.id is its primary key) plus a cheap
  array/boolean check - no repeated role-resolution CTEs.

  Security semantics are unchanged from cmdb_can_view_item(item_id):
  - the row's own permission (history.view / quality.view / alerts.view)
    still gates the whole policy, same as before
  - if the item still exists: visible when records.view is held AND
    (superuser / unscoped, OR the item's category is in the caller's
    viewable set) - same as cmdb_can_view_category()
  - if the item no longer exists: visible only when the caller has
    unscoped category access (no records.view check), same fallback as
    cmdb_has_unscoped_category_access() previously
  - cmdb_data_quality_issues additionally keeps its item_id IS NULL
    passthrough for client-level issues
*/

DROP POLICY IF EXISTS "Permitted users read item history" ON public.cmdb_item_history;
CREATE POLICY "Permitted users read item history"
  ON public.cmdb_item_history FOR SELECT TO authenticated
  USING (
    (SELECT public.cmdb_has_permission('history.view'))
    AND COALESCE(
      (
        SELECT (SELECT public.cmdb_has_permission('records.view'))
          AND (
            (SELECT public.cmdb_my_unscoped_item_access())
            OR items.category = ANY ((SELECT public.cmdb_my_viewable_item_categories())::text[])
          )
        FROM public.cmdb_items items
        WHERE items.id = cmdb_item_history.item_id
      ),
      (SELECT public.cmdb_my_unscoped_item_access())
    )
  );

DROP POLICY IF EXISTS "Permitted users read quality issues" ON public.cmdb_data_quality_issues;
CREATE POLICY "Permitted users read quality issues"
  ON public.cmdb_data_quality_issues FOR SELECT TO authenticated
  USING (
    (SELECT public.cmdb_has_permission('quality.view'))
    AND (
      item_id IS NULL
      OR COALESCE(
        (
          SELECT (SELECT public.cmdb_has_permission('records.view'))
            AND (
              (SELECT public.cmdb_my_unscoped_item_access())
              OR items.category = ANY ((SELECT public.cmdb_my_viewable_item_categories())::text[])
            )
          FROM public.cmdb_items items
          WHERE items.id = cmdb_data_quality_issues.item_id
        ),
        (SELECT public.cmdb_my_unscoped_item_access())
      )
    )
  );

DROP POLICY IF EXISTS "Permitted users read notification history" ON public.cmdb_expiration_notifications;
CREATE POLICY "Permitted users read notification history"
  ON public.cmdb_expiration_notifications FOR SELECT TO authenticated
  USING (
    (SELECT public.cmdb_has_permission('alerts.view'))
    AND COALESCE(
      (
        SELECT (SELECT public.cmdb_has_permission('records.view'))
          AND (
            (SELECT public.cmdb_my_unscoped_item_access())
            OR items.category = ANY ((SELECT public.cmdb_my_viewable_item_categories())::text[])
          )
        FROM public.cmdb_items items
        WHERE items.id = cmdb_expiration_notifications.item_id
      ),
      (SELECT public.cmdb_my_unscoped_item_access())
    )
  );

DROP POLICY IF EXISTS "Permitted users read renewal notification history" ON public.cmdb_renewal_notifications;
CREATE POLICY "Permitted users read renewal notification history"
  ON public.cmdb_renewal_notifications FOR SELECT TO authenticated
  USING (
    (SELECT public.cmdb_has_permission('alerts.view'))
    AND COALESCE(
      (
        SELECT (SELECT public.cmdb_has_permission('records.view'))
          AND (
            (SELECT public.cmdb_my_unscoped_item_access())
            OR items.category = ANY ((SELECT public.cmdb_my_viewable_item_categories())::text[])
          )
        FROM public.cmdb_items items
        WHERE items.id = cmdb_renewal_notifications.item_id
      ),
      (SELECT public.cmdb_my_unscoped_item_access())
    )
  );
