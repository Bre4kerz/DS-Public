/*
  # Jump host for client VPNs

  With NetBird each client usually exposes a single peer (a jump host); the
  technician connects the client's NetBird profile, opens RDP to that peer and
  hops from there to the target server. This stores that peer's NetBird IP or
  DNS name next to the VPN. The save RPC gains a p_jump_host argument, so the
  old 7-argument version is dropped and replaced.
*/

ALTER TABLE public.cmdb_client_vpn
  ADD COLUMN IF NOT EXISTS jump_host text NOT NULL DEFAULT '';

DROP FUNCTION IF EXISTS public.get_cmdb_client_vpn_authorized(uuid);

CREATE FUNCTION public.get_cmdb_client_vpn_authorized(p_client_id uuid)
RETURNS TABLE (
  vpn_type text,
  gateway text,
  profile_name text,
  username text,
  notes text,
  jump_host text,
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
    vpn.jump_host,
    vpn.password_secret_id IS NOT NULL
  FROM public.cmdb_client_vpn AS vpn
  WHERE vpn.client_id = p_client_id;
END;
$$;

DROP FUNCTION IF EXISTS public.save_cmdb_client_vpn_authorized(uuid, text, text, text, text, text, text);

-- p_vpn_type NULL or '' removes the client's VPN.
-- p_password: NULL keeps the stored password, '' clears it, any other value replaces it.
CREATE FUNCTION public.save_cmdb_client_vpn_authorized(
  p_client_id uuid,
  p_vpn_type text,
  p_gateway text,
  p_profile_name text,
  p_username text,
  p_notes text,
  p_jump_host text,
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
  clean_jump_host text;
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
  clean_jump_host := btrim(COALESCE(p_jump_host, ''));

  -- The jump host is handed to a local launcher on technicians' PCs, so only
  -- host-name characters are accepted.
  IF clean_jump_host <> '' AND clean_jump_host !~ '^[A-Za-z0-9.-]{1,253}$' THEN
    RAISE EXCEPTION 'Jump host must be an IP address or host name' USING ERRCODE = '22023';
  END IF;

  SELECT vpn.password_secret_id
  INTO existing_secret_id
  FROM public.cmdb_client_vpn AS vpn
  WHERE vpn.client_id = p_client_id;

  IF clean_type IS NULL THEN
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
      client_id, vpn_type, gateway, profile_name, username, password_secret_id, notes, jump_host, updated_at, updated_by
    )
    VALUES (
      p_client_id,
      clean_type,
      btrim(COALESCE(p_gateway, '')),
      btrim(COALESCE(p_profile_name, '')),
      btrim(COALESCE(p_username, '')),
      next_secret_id,
      btrim(COALESCE(p_notes, '')),
      clean_jump_host,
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
      jump_host = EXCLUDED.jump_host,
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
      'jump_host', clean_jump_host,
      'password_changed', p_password IS NOT NULL
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_cmdb_client_vpn_authorized(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_cmdb_client_vpn_authorized(uuid, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cmdb_client_vpn_authorized(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_cmdb_client_vpn_authorized(uuid, text, text, text, text, text, text, text) TO authenticated;
