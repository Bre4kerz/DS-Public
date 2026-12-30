-- Security audit 2026-11-06, finding 3 (medium, conditional):
-- A role manager (roles.manage) could change their own role row, e.g. viewer -> admin,
-- or delete it and insert a fresh one. The new row gets a new role_id, so it carries
-- none of the category scope or permission denials a permission manager set on the
-- old one. Role changes on your own row (matched by user_id or, for rows still bound
-- by email, by the signed-in email) are now refused unless you are a superuser.
-- Server-side work without a signed-in user (migrations, service role) is unaffected.

CREATE OR REPLACE FUNCTION public.prevent_self_cmdb_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_id uuid := auth.uid();
  caller_email text := lower(COALESCE(auth.jwt() ->> 'email', ''));
  touches_self boolean := false;
BEGIN
  IF caller_id IS NULL OR public.is_cmdb_superuser() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    touches_self := OLD.user_id = caller_id
      OR (caller_email <> '' AND lower(COALESCE(OLD.user_email, '')) = caller_email);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    touches_self := touches_self
      OR NEW.user_id = caller_id
      OR (caller_email <> '' AND lower(COALESCE(NEW.user_email, '')) = caller_email);
  END IF;

  IF touches_self THEN
    RAISE EXCEPTION 'You cannot change your own role. Ask another administrator.' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

REVOKE ALL ON FUNCTION public.prevent_self_cmdb_role_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prevent_self_cmdb_role_change ON public.cmdb_user_roles;
CREATE TRIGGER prevent_self_cmdb_role_change
  BEFORE INSERT OR UPDATE OR DELETE ON public.cmdb_user_roles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_cmdb_role_change();
