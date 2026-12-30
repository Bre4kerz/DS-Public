/*
  # Consistent role resolution and Vault cleanup

  1. cmdb_can_view_category / cmdb_can_edit_category picked the active role with
     LIMIT 1 and no ORDER BY, while cmdb_has_permission prefers the row linked by
     user_id. With both a user_id row and an email-only row, the two checks could
     read different roles. Both now use the same ordering.

  2. Deleting a client or item cascades to its credential rows, but the Vault
     secrets they point to were left behind. AFTER DELETE triggers on the
     credential tables now remove those secrets, including cascaded deletes.
*/

CREATE OR REPLACE FUNCTION public.cmdb_can_view_category(p_category text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH active_cmdb_role AS (
    SELECT id, role FROM public.cmdb_user_roles
    WHERE user_id = auth.uid()
       OR (user_id IS NULL AND lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', '')))
    ORDER BY (user_id = auth.uid()) DESC
    LIMIT 1
  )
  SELECT public.cmdb_has_permission('records.view') AND (
    EXISTS (SELECT 1 FROM active_cmdb_role WHERE role = 'superuser')
    OR NOT EXISTS (
      SELECT 1 FROM public.cmdb_user_category_access category_scope
      JOIN active_cmdb_role ON active_cmdb_role.id = category_scope.role_id
    )
    OR EXISTS (
      SELECT 1 FROM public.cmdb_user_category_access category_scope
      JOIN active_cmdb_role ON active_cmdb_role.id = category_scope.role_id
      WHERE category_scope.category = p_category AND category_scope.can_view
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.cmdb_can_edit_category(p_category text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH active_cmdb_role AS (
    SELECT id, role FROM public.cmdb_user_roles
    WHERE user_id = auth.uid()
       OR (user_id IS NULL AND lower(user_email) = lower(COALESCE(auth.jwt() ->> 'email', '')))
    ORDER BY (user_id = auth.uid()) DESC
    LIMIT 1
  )
  SELECT public.cmdb_has_permission('records.edit') AND (
    EXISTS (SELECT 1 FROM active_cmdb_role WHERE role = 'superuser')
    OR NOT EXISTS (
      SELECT 1 FROM public.cmdb_user_category_access category_scope
      JOIN active_cmdb_role ON active_cmdb_role.id = category_scope.role_id
    )
    OR EXISTS (
      SELECT 1 FROM public.cmdb_user_category_access category_scope
      JOIN active_cmdb_role ON active_cmdb_role.id = category_scope.role_id
      WHERE category_scope.category = p_category AND category_scope.can_edit
    )
  );
$$;

REVOKE ALL ON FUNCTION public.cmdb_can_view_category(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cmdb_can_edit_category(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cmdb_can_view_category(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cmdb_can_edit_category(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.cmdb_delete_item_credential_secrets()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
BEGIN
  DELETE FROM vault.secrets
  WHERE id IN (OLD.password_secret_id, OLD.alternative_password_secret_id);
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.cmdb_delete_client_domain_secret()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
BEGIN
  IF OLD.password_secret_id IS NOT NULL THEN
    DELETE FROM vault.secrets WHERE id = OLD.password_secret_id;
  END IF;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.cmdb_delete_item_credential_secrets() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cmdb_delete_client_domain_secret() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS cmdb_item_credentials_delete_secrets ON public.cmdb_item_credentials;
CREATE TRIGGER cmdb_item_credentials_delete_secrets
  AFTER DELETE ON public.cmdb_item_credentials
  FOR EACH ROW EXECUTE FUNCTION public.cmdb_delete_item_credential_secrets();

DROP TRIGGER IF EXISTS cmdb_client_domain_credentials_delete_secret ON public.cmdb_client_domain_credentials;
CREATE TRIGGER cmdb_client_domain_credentials_delete_secret
  AFTER DELETE ON public.cmdb_client_domain_credentials
  FOR EACH ROW EXECUTE FUNCTION public.cmdb_delete_client_domain_secret();
