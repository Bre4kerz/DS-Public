-- Security audit 2026-11-06, finding 1 (high):
-- Item credentials ignored the category scope. reveal_cmdb_credentials and
-- save_cmdb_credentials_authorized only required credentials.view / credentials.edit,
-- so a role limited to some categories could read or overwrite the credentials of any
-- record (item ids are visible in the item history). Domain and VPN credentials
-- already required the Servers category; item credentials now require the item's own
-- category: view to reveal, edit to save. An unknown item id is refused the same way,
-- so the response does not reveal whether the record exists.

CREATE OR REPLACE FUNCTION public.reveal_cmdb_credentials(p_item_id uuid)
RETURNS TABLE(username text, password text, alternative_username text, alternative_password text, notes text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'vault'
AS $function$
DECLARE
  item_category text;
BEGIN
  IF NOT public.cmdb_has_permission('credentials.view') THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  SELECT items.category INTO item_category
  FROM public.cmdb_items AS items
  WHERE items.id = p_item_id;

  IF NOT FOUND OR NOT public.cmdb_can_view_category(item_category) THEN
    RAISE EXCEPTION 'Credential access is not permitted' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.cmdb_credential_access_log (item_id, accessed_by, action)
  VALUES (p_item_id, auth.uid(), 'reveal');

  RETURN QUERY
  SELECT
    credentials.username,
    COALESCE(primary_secret.decrypted_secret, ''),
    credentials.alternative_username,
    COALESCE(alternative_secret.decrypted_secret, ''),
    credentials.notes
  FROM public.cmdb_item_credentials AS credentials
  LEFT JOIN vault.decrypted_secrets AS primary_secret
    ON primary_secret.id = credentials.password_secret_id
  LEFT JOIN vault.decrypted_secrets AS alternative_secret
    ON alternative_secret.id = credentials.alternative_password_secret_id
  WHERE credentials.item_id = p_item_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_cmdb_credentials_authorized(
  p_item_id uuid,
  p_username text,
  p_password text,
  p_alternative_username text,
  p_alternative_password text,
  p_notes text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  item_category text;
BEGIN
  IF NOT public.cmdb_has_permission('credentials.edit') THEN
    RAISE EXCEPTION 'Credential editing is not permitted' USING ERRCODE = '42501';
  END IF;

  SELECT items.category INTO item_category
  FROM public.cmdb_items AS items
  WHERE items.id = p_item_id;

  IF NOT FOUND OR NOT public.cmdb_can_edit_category(item_category) THEN
    RAISE EXCEPTION 'Credential editing is not permitted' USING ERRCODE = '42501';
  END IF;

  PERFORM public.save_cmdb_credentials(
    p_item_id, p_username, p_password, p_alternative_username,
    p_alternative_password, p_notes
  );
END;
$function$;

-- Grants are unchanged by CREATE OR REPLACE; restated so this file is self-contained.
REVOKE ALL ON FUNCTION public.reveal_cmdb_credentials(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_cmdb_credentials_authorized(uuid, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_cmdb_credentials_authorized(uuid, text, text, text, text, text) TO authenticated;
