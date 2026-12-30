/*
  Online status of a client's NetBird jump host, from the NetBird management API.

  The browser sends only a client id. The jump host is read through the caller's own
  session with get_cmdb_client_vpn_authorized, which enforces the credentials
  permission, so a user can only check hosts they are allowed to see. The NetBird
  token (NETBIRD_API_TOKEN, a service user's access token) never leaves this function.

  The management API has no latency or connection type (P2P/relayed): those only
  exist on each NetBird client. This reports connected / last seen.
*/
import { createClient } from 'npm:@supabase/supabase-js@2'

type NetbirdPeer = {
  id: string
  name: string
  hostname: string
  ip: string
  dns_label: string
  connected: boolean
  last_seen: string
  os: string
  version: string
  /** Public IP the peer last connected from. */
  connection_ip: string
  country_code: string
  city_name: string
}

const NETBIRD_API = 'https://api.netbird.io/api'
const TIMEOUT_MS = 8000
const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

async function netbird(path: string, token: string): Promise<NetbirdPeer[]> {
  const response = await fetch(`${NETBIRD_API}${path}`, {
    headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status === 401 || response.status === 403) throw new Error('NetBird rejected the API token. Check NETBIRD_API_TOKEN and the service user role.')
  if (!response.ok) throw new Error(`NetBird API responded ${response.status}.`)
  return await response.json()
}

/** Matches the stored jump host against a peer: IP, DNS label (with or without domain), name or hostname. */
function matches(peer: NetbirdPeer, host: string): boolean {
  const wanted = host.toLowerCase()
  const label = (peer.dns_label ?? '').toLowerCase()
  return [peer.ip, label, label.split('.')[0], peer.name, peer.hostname]
    .some(value => (value ?? '').toLowerCase() === wanted)
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ state: 'error', message: 'Use POST.' }, 405)

  const token = Deno.env.get('NETBIRD_API_TOKEN')
  if (!token) return json({ state: 'error', message: 'NetBird API token is not configured.' })

  let clientId = ''
  try {
    clientId = String((await request.json())?.clientId ?? '')
  } catch {
    return json({ state: 'error', message: 'Invalid request body.' }, 400)
  }
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return json({ state: 'error', message: 'Invalid client id.' }, 400)

  // Read the jump host as the caller, so the database permission check applies.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: request.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data, error } = await supabase.rpc('get_cmdb_client_vpn_authorized', { p_client_id: clientId })
  if (error) return json({ state: 'error', message: 'You are not allowed to view this VPN.' }, 403)

  const vpn = Array.isArray(data) ? data[0] : data
  const jumpHost = String(vpn?.jump_host ?? '').trim()
  if (vpn?.vpn_type !== 'netbird' || !jumpHost) return json({ state: 'not_configured' })
  // The stored value may carry the Remote Desktop port (10.0.0.50:3390); NetBird knows the host only.
  const host = jumpHost.replace(/:\d{1,5}$/, '')

  try {
    const peers = IPV4.test(host)
      ? await netbird(`/peers?ip=${encodeURIComponent(host)}`, token)
      : await netbird('/peers', token)
    const peer = peers.find(candidate => matches(candidate, host))
    const checkedAt = new Date().toISOString()
    if (!peer) return json({ state: 'not_found', host, checkedAt })
    return json({
      state: peer.connected ? 'online' : 'offline',
      host,
      name: peer.name,
      ip: peer.ip,
      lastSeen: peer.last_seen,
      os: peer.os,
      version: peer.version,
      publicIp: peer.connection_ip ?? '',
      countryCode: peer.country_code ?? '',
      city: peer.city_name ?? '',
      checkedAt,
    })
  } catch (lookupError) {
    const message = lookupError instanceof Error && lookupError.name !== 'TimeoutError'
      ? lookupError.message
      : 'NetBird did not answer in time.'
    console.error('[netbird-peer-status]', message)
    return json({ state: 'error', message })
  }
})
