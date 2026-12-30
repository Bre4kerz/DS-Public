/*
  # Client VPN access

  Stores the VPN each client requires (FortiClient, Palo Alto GlobalProtect or
  NetBird) with its gateway, profile and login. The password lives in Supabase
  Vault and is never returned by regular queries; the table is not reachable
  from the browser. Access goes through narrowly scoped RPC functions that
  require `credentials.view` / `credentials.edit` and access to the Servers
  category, mirroring cmdb_client_domain_credentials. Every reveal and save is
  written to cmdb_audit_logs (without the secret).
*/

CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE;

CREATE TABLE IF NOT EXISTS public.cmdb_client_vpn (
  client_id uuid PRIMARY KEY REFERENCES public.cmdb_clients(id) ON DELETE CASCADE,
  vpn_type text NOT NULL CHECK (vpn_type IN ('fortinet', 'paloalto', 'netbird')),
  gateway text NOT NULL DEFAULT '',
  profile_name text NOT NULL DEFAULT '',
  username text NOT NULL DEFAULT '',
  password_secret_id uuid,
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.cmdb_client_vpn ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cmdb_client_vpn FROM anon, authenticated;

-- Metadata only (no password).
CREATE OR REPLACE FUNCTION public.get_cmdb_client_vpn_authorized(p_client_id uuid)
RETURNS TABLE (
  vpn_type text,
  gateway text,
  profile_name text,
  username text,
  notes text,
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
    RAISE EXCEPTION 'VPN access is not permitted' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    vpn.vpn_type,
    vpn.gateway,
    vpn.profile_name,
    vpn.username,
    vpn.notes,
    vpn.password_secret_id IS NOT NULL
  FROM public.cmdb_client_vpn AS vpn
  WHERE vpn.client_id = p_client_id;
END;
$$;

-- Returns the decrypted password and records the access.
CREATE OR REPLACE FUNCTION public.reveal_cmdb_client_vpn_password_authorized(p_client_id uuid)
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
    RAISE EXCEPTION 'VPN access is not permitted' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(secrets.decrypted_secret, '')
  INTO secret_value
  FROM public.cmdb_client_vpn AS vpn
  LEFT JOIN vault.decrypted_secrets AS secrets
    ON secrets.id = vpn.password_secret_id
  WHERE vpn.client_id = p_client_id;

  IF NOT FOUND THEN
    RETURN '';
  END IF;

  SELECT clients.name INTO client_name
  FROM public.cmdb_clients AS clients
  WHERE clients.id = p_client_id;

  INSERT INTO public.cmdb_audit_logs (
    actor_user_id, actor_email, event_type, action, entity_type, entity_id, entity_name, summary
  )
  VALUES (
    auth.uid(),
    auth.jwt() ->> 'email',
    'security',
    'reveal',
    'cmdb_client_vpn',
    p_client_id::text,
    client_name,
    'VPN password revealed: ' || COALESCE(client_name, p_client_id::text)
  );

  RETURN secret_value;
END;
$$;

-- p_vpn_type NULL or '' removes the client's VPN.
-- p_password: NULL keeps the stored password, '' clears it, any other value replaces it.
CREATE OR REPLACE FUNCTION public.save_cmdb_client_vpn_authorized(
  p_client_id uuid,
  p_vpn_type text,
  p_gateway text,
  p_profile_name text,
  p_username text,
  p_notes text,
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
  clean_type text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.cmdb_has_permission('credentials.edit')
     OR NOT public.cmdb_can_edit_category('Servers') THEN
    RAISE EXCEPTION 'VPN editing is not permitted' USING ERRCODE = '42501';
  END IF;

  SELECT clients.name INTO client_name
  FROM public.cmdb_clients AS clients
  WHERE clients.id = p_client_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CMDB client not found' USING ERRCODE = 'P0002';
  END IF;

  clean_type := NULLIF(lower(btrim(COALESCE(p_vpn_type, ''))), '');

  SELECT vpn.password_secret_id
  INTO existing_secret_id
  FROM public.cmdb_client_vpn AS vpn
  WHERE vpn.client_id = p_client_id;

  IF clean_type IS NULL THEN
    -- Removing the VPN also removes its secret (the delete trigger handles Vault).
    DELETE FROM public.cmdb_client_vpn WHERE client_id = p_client_id;
  ELSE
    next_secret_id := existing_secret_id;
    IF p_password IS NOT NULL THEN
      IF existing_secret_id IS NOT NULL THEN
        DELETE FROM vault.secrets WHERE id = existing_secret_id;
      END IF;
      next_secret_id := NULL;
      IF p_password <> '' THEN
        next_secret_id := vault.create_secret(
          p_password,
          'cmdb-client-' || p_client_id || '-vpn',
          'CMDB client VPN password'
        );
      END IF;
    END IF;

    INSERT INTO public.cmdb_client_vpn (
      client_id, vpn_type, gateway, profile_name, username, password_secret_id, notes, updated_at, updated_by
    )
    VALUES (
      p_client_id,
      clean_type,
      btrim(COALESCE(p_gateway, '')),
      btrim(COALESCE(p_profile_name, '')),
      btrim(COALESCE(p_username, '')),
      next_secret_id,
      btrim(COALESCE(p_notes, '')),
      now(),
      auth.uid()
    )
    ON CONFLICT (client_id) DO UPDATE SET
      vpn_type = EXCLUDED.vpn_type,
      gateway = EXCLUDED.gateway,
      profile_name = EXCLUDED.profile_name,
      username = EXCLUDED.username,
      password_secret_id = EXCLUDED.password_secret_id,
      notes = EXCLUDED.notes,
      updated_at = EXCLUDED.updated_at,
      updated_by = EXCLUDED.updated_by;
  END IF;

  INSERT INTO public.cmdb_audit_logs (
    actor_user_id, actor_email, event_type, action, entity_type, entity_id, entity_name, summary, new_data
  )
  VALUES (
    auth.uid(),
    auth.jwt() ->> 'email',
    'security',
    CASE WHEN clean_type IS NULL THEN 'delete' ELSE 'save' END,
    'cmdb_client_vpn',
    p_client_id::text,
    client_name,
    CASE WHEN clean_type IS NULL
      THEN 'VPN removed: ' || COALESCE(client_name, p_client_id::text)
      ELSE 'VPN saved: ' || COALESCE(client_name, p_client_id::text)
    END,
    jsonb_build_object(
      'vpn_type', clean_type,
      'gateway', btrim(COALESCE(p_gateway, '')),
      'profile_name', btrim(COALESCE(p_profile_name, '')),
      'username', btrim(COALESCE(p_username, '')),
      'password_changed', p_password IS NOT NULL
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cmdb_delete_client_vpn_secret()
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

DROP TRIGGER IF EXISTS cmdb_client_vpn_delete_secret ON public.cmdb_client_vpn;
CREATE TRIGGER cmdb_client_vpn_delete_secret
  AFTER DELETE ON public.cmdb_client_vpn
  FOR EACH ROW EXECUTE FUNCTION public.cmdb_delete_client_vpn_secret();

REVOKE ALL ON FUNCTION public.get_cmdb_client_vpn_authorized(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reveal_cmdb_client_vpn_password_authorized(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_cmdb_client_vpn_authorized(uuid, text, text, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cmdb_delete_client_vpn_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_cmdb_client_vpn_authorized(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reveal_cmdb_client_vpn_password_authorized(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_cmdb_client_vpn_authorized(uuid, text, text, text, text, text, text) TO authenticated;
