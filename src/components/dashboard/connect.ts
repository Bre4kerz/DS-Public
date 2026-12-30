import type { CmdbItem, VpnType } from '../../lib/supabase'

export type Connection =
  | { kind: 'teamviewer'; id: string }
  | { kind: 'rdp'; host: string }
  | { kind: 'web'; url: string; host: string }

const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/
const HOSTNAME = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i

/** TeamViewer IDs are 9-10 digits, often typed with spaces ("123 456 789"). */
export function parseTeamViewerId(value: string): string | null {
  const digits = value.replace(/[\s-]/g, '')
  return /^\d{8,12}$/.test(digits) ? digits : null
}

/** First IPv4 address or host name in the field, ignoring ports and extra notes. */
export function parseHost(value: string): string | null {
  const token = value.trim().split(/[\s,;/]+/)[0]?.replace(/:\d+$/, '') ?? ''
  if (IPV4.test(token)) return token
  // A bare number is an ID, not a host.
  if (/^\d+$/.test(token)) return null
  return HOSTNAME.test(token) ? token : null
}

/**
 * Picks how to connect to a record from its type, category and identifier.
 * The identifier lives in the "IP / identifier" field (`ip`).
 */
export function detectConnection(item: Pick<CmdbItem, 'category' | 'item_type' | 'type' | 'ip'>): Connection | null {
  const type = `${item.item_type ?? ''} ${item.type ?? ''}`.toLowerCase()
  const ip = item.ip ?? ''

  if (/team\s*viewer/.test(type)) {
    const id = parseTeamViewerId(ip)
    return id ? { kind: 'teamviewer', id } : null
  }

  const host = parseHost(ip)
  if (!host) return null

  // Out-of-band management consoles (iDRAC, iLO, ILOM) open in the browser.
  if (/\bi\s*drac|\bilom?\b|\bilo\b/.test(type)) {
    return { kind: 'web', url: `https://${host}`, host }
  }

  if (/\brdp\b/.test(type) || item.category === 'Servers') {
    return { kind: 'rdp', host }
  }

  return null
}

export const teamViewerUrl = (id: string) => `teamviewer10://control?device=${encodeURIComponent(id)}`

/** Contents of a .rdp file. The password is never written; Windows asks for it. */
export function buildRdpFile({ host, username }: { host: string; username?: string }): string {
  const lines = [
    `full address:s:${host}`,
    ...(username ? [`username:s:${username}`] : []),
    'prompt for credentials:i:1',
    'screen mode id:i:2',
    'use multimon:i:0',
    'audiomode:i:0',
    'redirectclipboard:i:1',
    'authentication level:i:2',
  ]
  return lines.join('\r\n') + '\r\n'
}

export function downloadRdpFile(fileName: string, contents: string) {
  const blob = new Blob([contents], { type: 'application/x-rdp' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${fileName.replace(/[^\w.-]+/g, '_') || 'connection'}.rdp`
  anchor.click()
  URL.revokeObjectURL(url)
}

/** Jump host: an IP or host name, optionally with the Remote Desktop port (10.0.0.50:3390). */
export function isJumpHost(value: string): boolean {
  const match = /^[A-Za-z0-9.-]{1,253}(?::(\d{1,5}))?$/.exec(value)
  if (!match) return false
  const port = match[1] === undefined ? null : Number(match[1])
  return port === null || (port >= 1 && port <= 65535)
}

/** Where technicians download the Windows launcher that handles ds-netbird:// links. */
export const NETBIRD_LAUNCHER_SETUP_URL = '/tools/ds-netbird-setup.ps1'

/**
 * Link for the local NetBird launcher (public/tools/ds-netbird-setup.ps1): it selects the
 * client's NetBird profile, runs `netbird up` and opens RDP to the jump host. The launcher
 * re-validates every value, so this only builds the link.
 */
export function netbirdLaunchUrl({ profile, host, user }: { profile?: string; host?: string; user?: string }): string | null {
  const params = new URLSearchParams()
  if (profile && /^[A-Za-z0-9._-]{1,64}$/.test(profile)) params.set('profile', profile)
  if (host && isJumpHost(host)) params.set('host', host)
  if (user && /^[A-Za-z0-9._@\\-]{1,128}$/.test(user)) params.set('user', user)
  if (!params.has('profile') && !params.has('host')) return null
  return `ds-netbird://connect?${params.toString()}`
}

/** "just now", "5 min ago", "3 h ago", "2 d ago" from an ISO date; '' when unknown. */
export function formatLastSeen(iso: string | undefined, now = Date.now()): string {
  const time = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(time)) return ''
  const minutes = Math.max(0, Math.round((now - time) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}

export const VPN_LABELS: Record<VpnType, string> = {
  fortinet: 'FortiClient (Fortinet)',
  paloalto: 'GlobalProtect (Palo Alto)',
  netbird: 'NetBird',
}
