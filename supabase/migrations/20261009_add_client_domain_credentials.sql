/*
  # Client domain credentials

  Stores one Active Directory / DNS domain per client together with its
  administrative username and password. The password lives in Supabase Vault and
  is never returned by regular queries; the table is not reachable from the
  browser. Access goes through narrowly scoped RPC functions that require
  `credentials.view` / `credentials.edit` and access to the Servers category.
  Every reveal and save is written to cmdb_audit_logs (without the secret).
*/

CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE;

CREATE TABLE IF NOT EXISTS public.cmdb_client_domain_credentials (
  client_id uuid PRIMARY KEY REFERENCES public.cmdb_clients(id) ON DELETE CASCADE,
  domain text NOT NULL DEFAULT '',
  username text NOT NULL DEFAULT '',
  password_secret_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.cmdb_client_domain_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cmdb_client_domain_credentials FROM anon, authenticated;

-- Metadata only (domain, username, whether a password exists).
CREATE OR REPLACE FUNCTION public.get_cmdb_client_domain_authorized(p_client_id uuid)
RETURNS TABLE (
  domain text,
  username text,
  has_password boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.cmdb_has_permission('credentials.view')
     OR NOT public.cmdb_can_view_category('Servers') THEN
    RAISE EXCEPTION 'Domain credential access is not permitted' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    credentials.domain,
    credentials.username,
    credentials.password_secret_id IS NOT NULL
  FROM public.cmdb_client_domain_credentials AS credentials
  WHERE credentials.client_id = p_client_id;
END;
$$;

-- Returns the decrypted password and records the access.
CREATE OR REPLACE FUNCTION public.reveal_cmdb_client_domain_password_authorized(p_client_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  secret_value text;
  client_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.cmdb_has_permission('credentials.view')
     OR NOT public.cmdb_can_view_category('Servers') THEN
    RAISE EXCEPTION 'Domain credential access is not permitted' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(secrets.decrypted_secret, '')
  INTO secret_value
  FROM public.cmdb_client_domain_credentials AS credentials
  LEFT JOIN vault.decrypted_secrets AS secrets
    ON secrets.id = credentials.password_secret_id
  WHERE credentials.client_id = p_client_id;

  IF NOT FOUND THEN
    RETURN '';
  END IF;

  SELECT clients.name INTO client_name
  FROM public.cmdb_clients AS clients
  WHERE clients.id = p_client_id;

  INSERT INTO public.cmdb_audit_logs (
    actor_user_id,
    actor_email,
    event_type,
    action,
    entity_type,
    entity_id,
    entity_name,
    summary
  )
  VALUES (
    auth.uid(),
    auth.jwt() ->> 'email',
    'security',
    'reveal',
    'cmdb_client_domain_credentials',
    p_client_id::text,
    client_name,
    'Domain password revealed: ' || COALESCE(client_name, p_client_id::text)
  );

  RETURN secret_value;
END;
$$;

-- p_password: NULL keeps the stored password, '' clears it, any other value replaces it.
CREATE OR REPLACE FUNCTION public.save_cmdb_client_domain_authorized(
  p_client_id uuid,
  p_domain text,
  p_username text,
  p_password text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  client_name text;
  existing_secret_id uuid;
  next_secret_id uuid;
  clean_domain text;
  clean_username text;
  contains_data boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.cmdb_has_permission('credentials.edit')
     OR NOT public.cmdb_can_edit_category('Servers') THEN
    RAISE EXCEPTION 'Domain credential editing is not permitted' USING ERRCODE = '42501';
  END IF;

  SELECT clients.name INTO client_name
  FROM public.cmdb_clients AS clients
  WHERE clients.id = p_client_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CMDB client not found' USING ERRCODE = 'P0002';
  END IF;

  clean_domain := btrim(COALESCE(p_domain, ''));
  clean_username := btrim(COALESCE(p_username, ''));

  SELECT credentials.password_secret_id
  INTO existing_secret_id
  FROM public.cmdb_client_domain_credentials AS credentials
  WHERE credentials.client_id = p_client_id;

  next_secret_id := existing_secret_id;

  IF p_password IS NOT NULL THEN
    IF existing_secret_id IS NOT NULL THEN
      DELETE FROM vault.secrets WHERE id = existing_secret_id;
    END IF;
    next_secret_id := NULL;
    IF p_password <> '' THEN
      next_secret_id := vault.create_secret(
        p_password,
        'cmdb-client-' || p_client_id || '-domain',
        'CMDB client domain password'
      );
    END IF;
  END IF;

  contains_data := clean_domain <> '' OR clean_username <> '' OR next_secret_id IS NOT NULL;

  IF contains_data THEN
    INSERT INTO public.cmdb_client_domain_credentials (
      client_id,
      domain,
      username,
      password_secret_id,
      updated_at,
      updated_by
    )
    VALUES (
      p_client_id,
      clean_domain,
      clean_username,
      next_secret_id,
      now(),
      auth.uid()
    )
    ON CONFLICT (client_id) DO UPDATE SET
      domain = EXCLUDED.domain,
      username = EXCLUDED.username,
      password_secret_id = EXCLUDED.password_secret_id,
      updated_at = EXCLUDED.updated_at,
      updated_by = EXCLUDED.updated_by;
  ELSE
    DELETE FROM public.cmdb_client_domain_credentials WHERE client_id = p_client_id;
  END IF;

  INSERT INTO public.cmdb_audit_logs (
    actor_user_id,
    actor_email,
    event_type,
    action,
    entity_type,
    entity_id,
    entity_name,
    summary,
    new_data
  )
  VALUES (
    auth.uid(),
    auth.jwt() ->> 'email',
    'security',
    'save',
    'cmdb_client_domain_credentials',
    p_client_id::text,
    client_name,
    'Domain credentials saved: ' || COALESCE(client_name, p_client_id::text),
    jsonb_build_object(
      'domain', clean_domain,
      'username', clean_username,
      'password_changed', p_password IS NOT NULL,
      'has_password', next_secret_id IS NOT NULL
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_cmdb_client_domain_authorized(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reveal_cmdb_client_domain_password_authorized(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_cmdb_client_domain_authorized(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cmdb_client_domain_authorized(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reveal_cmdb_client_domain_password_authorized(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_cmdb_client_domain_authorized(uuid, text, text, text) TO authenticated;
