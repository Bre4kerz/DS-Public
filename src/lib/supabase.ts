import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Passkeys are still an opt-in (experimental) API in supabase-js; without the flag every
// passkey method throws. They also need Authentication → Passkeys enabled in Supabase.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { experimental: { passkey: true } },
})

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Unknown error'
}

const PAGE_SIZE = 1000

/**
 * PostgREST caps each response (1000 rows by default), so read every page.
 * `buildQuery` must apply a stable order so pages do not overlap.
 */
export async function fetchAllRows<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) return rows
  }
}

export function clearLocalSupabaseSession(): void {
  try {
    const projectRef = new URL(supabaseUrl).hostname.split('.')[0]
    localStorage.removeItem(`sb-${projectRef}-auth-token`)
    localStorage.removeItem(`sb-${projectRef}-auth-token-code-verifier`)
  } catch {
    // The in-memory React session is still cleared when storage is unavailable.
  }
}

export type CmdbClient = {
  id: string
  name: string
  notes: string
  created_at: string
  /** Archivo del logo en el bucket client-logos; null = iniciales. */
  logo_path?: string | null
}

export type CmdbItem = {
  id: string
  client_id: string
  category: string
  type: string
  item_type: string
  name: string
  domain_version: string
  role_use: string
  vendor: string
  branch: string
  qty: number
  ip: string
  serial: string
  email: string
  expiration_date: string | null
  expiration_not_required: boolean
  notes: string
  sort_order: number
  has_credentials: boolean
  status: string
  process: string
  process_updated_at: string | null
  process_stale_days: number
  updated_by: string
  created_at: string
  updated_at: string
  cmdb_clients?: CmdbClient
}

export type ItemHistory = {
  id: string
  item_id: string
  user_email: string
  changed_at: string
  changes: Record<string, { from: unknown; to: unknown }>
}

export type UserRole = {
  id: string
  user_email: string
  role: 'superuser' | 'admin' | 'viewer'
  created_at: string
}

export type ItemStatus = 'OK' | 'Expiring' | 'Expired' | 'No date' | 'Not required'

function getCalendarDayDifference(expirationDate: string): number {
  const [year, month, day] = expirationDate.split('-').map(Number)
  if (!year || !month || !day) return Number.NaN
  const now = new Date()
  const expirationDay = Date.UTC(year, month - 1, day)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((expirationDay - today) / (1000 * 60 * 60 * 24))
}

export function getItemStatus(expiration_date: string | null, expirationNotRequired = false): ItemStatus {
  if (expirationNotRequired) return 'Not required'
  if (!expiration_date) return 'No date'
  const diffDays = getCalendarDayDifference(expiration_date)
  if (Number.isNaN(diffDays)) return 'No date'
  if (diffDays < 0) return 'Expired'
  if (diffDays <= 30) return 'Expiring'
  return 'OK'
}

export function getDaysUntilExpiration(expiration_date: string | null): number | null {
  if (!expiration_date) return null
  const diffDays = getCalendarDayDifference(expiration_date)
  return Number.isNaN(diffDays) ? null : diffDays
}

export type ClientSummary = {
  services: number
  licenses: number
  expiring: number
  critical: number
}

export function computeClientSummary(items: CmdbItem[]): ClientSummary {
  const licenseCategories = ['Licenses', 'Antivirus', 'Backup']
  return {
    services: items.length,
    licenses: items.filter(i => licenseCategories.includes(i.category)).length,
    expiring: items.filter(i => getItemStatus(i.expiration_date, i.expiration_not_required) === 'Expiring').length,
    critical: items.filter(i => getItemStatus(i.expiration_date, i.expiration_not_required) === 'Expired').length,
  }
}

export type SectionData = {
  title: string
  rows: Array<{
    id: string
    type: string
    name: string
    domain: string
    role: string
    ip: string
    status: ItemStatus
    item: CmdbItem
  }>
}

export type Credentials = {
  user: string
  password: string
  user_alt: string
  password_alt: string
  notes: string
}

export type CredentialBulkField =
  | 'username'
  | 'password'
  | 'alternative_username'
  | 'alternative_password'

export type ItemBulkField =
  | 'item_type'
  | 'domain_version'
  | 'role_use'
  | 'vendor'
  | 'branch'
  | 'ip'
  | 'serial'
  | 'email'
  | 'process'

export function hasCredentials(item: CmdbItem): boolean {
  return item.has_credentials === true
}

export async function revealCredentials(itemId: string): Promise<Credentials> {
  const { data, error } = await supabase.rpc('reveal_cmdb_credentials_authorized', { p_item_id: itemId }).maybeSingle()
  if (error) throw error
  const credentials = data as {
    username?: string
    password?: string
    alternative_username?: string
    alternative_password?: string
    notes?: string
  } | null

  return {
    user: credentials?.username ?? '',
    password: credentials?.password ?? '',
    user_alt: credentials?.alternative_username ?? '',
    password_alt: credentials?.alternative_password ?? '',
    notes: credentials?.notes ?? '',
  }
}

export async function saveCredentials(itemId: string, credentials: Credentials): Promise<void> {
  const { error } = await supabase.rpc('save_cmdb_credentials_authorized', {
    p_item_id: itemId,
    p_username: credentials.user,
    p_password: credentials.password,
    p_alternative_username: credentials.user_alt,
    p_alternative_password: credentials.password_alt,
    p_notes: credentials.notes,
  })
  if (error) throw error
}

export type ClientDomainCredentials = {
  domain: string
  username: string
  hasPassword: boolean
}

export async function getClientDomainCredentials(clientId: string): Promise<ClientDomainCredentials | null> {
  const { data, error } = await supabase
    .rpc('get_cmdb_client_domain_authorized', { p_client_id: clientId })
    .maybeSingle()
  if (error) throw error
  const row = data as { domain?: string; username?: string; has_password?: boolean } | null
  if (!row) return null
  return {
    domain: row.domain ?? '',
    username: row.username ?? '',
    hasPassword: row.has_password === true,
  }
}

export async function revealClientDomainPassword(clientId: string): Promise<string> {
  const { data, error } = await supabase.rpc('reveal_cmdb_client_domain_password_authorized', {
    p_client_id: clientId,
  })
  if (error) throw error
  return typeof data === 'string' ? data : ''
}

/** `password`: undefined keeps the stored password, '' clears it, any other value replaces it. */
export async function saveClientDomainCredentials(
  clientId: string,
  values: { domain: string; username: string; password?: string },
): Promise<void> {
  const { error } = await supabase.rpc('save_cmdb_client_domain_authorized', {
    p_client_id: clientId,
    p_domain: values.domain,
    p_username: values.username,
    p_password: values.password ?? null,
  })
  if (error) throw error
}

export type VpnType = 'fortinet' | 'paloalto' | 'netbird'

export type ClientVpn = {
  vpnType: VpnType
  gateway: string
  profileName: string
  username: string
  notes: string
  /** NetBird: IP or name of the client's jump host peer. */
  jumpHost: string
  hasPassword: boolean
}

export async function getClientVpn(clientId: string): Promise<ClientVpn | null> {
  const { data, error } = await supabase
    .rpc('get_cmdb_client_vpn_authorized', { p_client_id: clientId })
    .maybeSingle()
  if (error) throw error
  const row = data as {
    vpn_type?: VpnType
    gateway?: string
    profile_name?: string
    username?: string
    notes?: string
    jump_host?: string
    has_password?: boolean
  } | null
  if (!row?.vpn_type) return null
  return {
    vpnType: row.vpn_type,
    gateway: row.gateway ?? '',
    profileName: row.profile_name ?? '',
    username: row.username ?? '',
    notes: row.notes ?? '',
    jumpHost: row.jump_host ?? '',
    hasPassword: row.has_password === true,
  }
}

export async function revealClientVpnPassword(clientId: string): Promise<string> {
  const { data, error } = await supabase.rpc('reveal_cmdb_client_vpn_password_authorized', {
    p_client_id: clientId,
  })
  if (error) throw error
  return typeof data === 'string' ? data : ''
}

/** Jump host status from the NetBird management API (edge function netbird-peer-status). */
export type NetbirdPeerStatus =
  | {
      state: 'online' | 'offline'
      host: string
      name: string
      ip: string
      lastSeen: string
      os: string
      /** NetBird agent version on the jump host. */
      version: string
      /** Public IP the peer last connected from, and where NetBird places it. */
      publicIp: string
      countryCode: string
      city: string
      checkedAt: string
    }
  | { state: 'not_found'; host: string; checkedAt: string }
  | { state: 'not_configured' }
  | { state: 'error'; message: string }

export async function getNetbirdPeerStatus(clientId: string): Promise<NetbirdPeerStatus> {
  const { data, error } = await supabase.functions.invoke('netbird-peer-status', { body: { clientId } })
  if (error) return { state: 'error', message: error.message }
  return (data ?? { state: 'error', message: 'Empty response' }) as NetbirdPeerStatus
}

/**
 * `vpnType: null` removes the client's VPN.
 * `password`: undefined keeps the stored password, '' clears it, any other value replaces it.
 */
export async function saveClientVpn(
  clientId: string,
  values: { vpnType: VpnType | null; gateway: string; profileName: string; username: string; notes: string; jumpHost: string; password?: string },
): Promise<void> {
  const { error } = await supabase.rpc('save_cmdb_client_vpn_authorized', {
    p_client_id: clientId,
    p_vpn_type: values.vpnType ?? '',
    p_gateway: values.gateway,
    p_profile_name: values.profileName,
    p_username: values.username,
    p_notes: values.notes,
    p_jump_host: values.jumpHost,
    p_password: values.password ?? null,
  })
  if (error) throw error
}

export async function bulkReplaceCredentials({
  clientId,
  category,
  field,
  oldValue,
  newValue,
  preview,
}: {
  clientId: string
  category: string
  field: CredentialBulkField
  oldValue: string
  newValue: string
  preview: boolean
}): Promise<number> {
  const { data, error } = await supabase.rpc('bulk_replace_cmdb_credentials_authorized', {
    p_client_id: clientId,
    p_category: category,
    p_field: field,
    p_old_value: oldValue,
    p_new_value: newValue,
    p_preview: preview,
  })
  if (error) throw error
  return typeof data === 'number' ? data : Number(data ?? 0)
}

export async function bulkReplaceItemField({
  clientId,
  category,
  field,
  oldValue,
  newValue,
  preview,
}: {
  clientId: string
  category: string
  field: ItemBulkField
  oldValue: string
  newValue: string
  preview: boolean
}): Promise<number> {
  const { data, error } = await supabase.rpc('bulk_replace_cmdb_item_field_authorized', {
    p_client_id: clientId,
    p_category: category,
    p_field: field,
    p_old_value: oldValue,
    p_new_value: newValue,
    p_preview: preview,
  })
  if (error) throw error
  return typeof data === 'number' ? data : Number(data ?? 0)
}

export async function bulkDeleteItems({
  clientId,
  category,
  itemIds,
}: {
  clientId: string
  category: string
  itemIds: string[]
}): Promise<number> {
  if (itemIds.length === 0) return 0
  const { data, error } = await supabase
    .from('cmdb_items')
    .delete()
    .eq('client_id', clientId)
    .eq('category', category)
    .in('id', itemIds)
    .select('id')
  if (error) throw error
  return data?.length ?? 0
}

export function groupItemsByCategory(items: CmdbItem[]): SectionData[] {
  const grouped = new Map<string, SectionData['rows']>()
  for (const item of items) {
    const rows = grouped.get(item.category) ?? []
    rows.push({
      id: item.id,
      type: item.item_type || item.type,
      name: item.name,
      domain: item.domain_version,
      role: item.role_use,
      ip: item.ip,
      status: getItemStatus(item.expiration_date, item.expiration_not_required),
      item,
    })
    grouped.set(item.category, rows)
  }
  const order = ['Servers', 'NAS/Storage', 'Remote Access', 'OA Devices', 'Managed services', 'Licenses', 'Services', 'Firewall', 'VPN', 'Antivirus', 'Backup', 'Red']
  return Array.from(grouped.entries())
    .sort((a, b) => {
      const ia = order.indexOf(a[0])
      const ib = order.indexOf(b[0])
      if (ia === -1 && ib === -1) return a[0].localeCompare(b[0])
      if (ia === -1) return 1
      if (ib === -1) return -1
      return ia - ib
    })
    .map(([title, rows]) => ({ title, rows }))
}
