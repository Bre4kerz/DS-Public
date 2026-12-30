import { describe, expect, it } from 'vitest'
import { buildRdpFile, detectConnection, formatLastSeen, netbirdLaunchUrl, parseHost, parseTeamViewerId, teamViewerUrl } from './connect'

const item = (fields: { category?: string; item_type?: string; type?: string; ip?: string }) => ({
  category: fields.category ?? 'Remote Access',
  item_type: fields.item_type ?? '',
  type: fields.type ?? '',
  ip: fields.ip ?? '',
})

describe('connection detection', () => {
  it('reads TeamViewer IDs with spaces in any type spelling', () => {
    expect(parseTeamViewerId('123 456 789')).toBe('123456789')
    expect(detectConnection(item({ item_type: 'Teamviewer', ip: '1 234 567 890' })))
      .toEqual({ kind: 'teamviewer', id: '1234567890' })
    expect(detectConnection(item({ item_type: 'teamviewer', ip: '' }))).toBeNull()
  })

  it('does not treat an IP as a TeamViewer ID', () => {
    expect(detectConnection(item({ item_type: 'TeamViewer', ip: '192.168.1.10' }))).toBeNull()
  })

  it('opens iDRAC and iLO consoles over HTTPS', () => {
    expect(detectConnection(item({ item_type: 'iDRAC', ip: '10.0.0.5' })))
      .toEqual({ kind: 'web', url: 'https://10.0.0.5', host: '10.0.0.5' })
    expect(detectConnection(item({ item_type: 'iLO', ip: '10.0.0.6' }))?.kind).toBe('web')
  })

  it('uses RDP for servers and RDP records', () => {
    expect(detectConnection(item({ category: 'Servers', item_type: 'Virtual', ip: '10.0.0.20' })))
      .toEqual({ kind: 'rdp', host: '10.0.0.20' })
    expect(detectConnection(item({ item_type: 'RDP', ip: 'srv01.corp.local:3389' })))
      .toEqual({ kind: 'rdp', host: 'srv01.corp.local' })
    expect(detectConnection(item({ category: 'Servers', ip: '1' }))).toBeNull()
  })

  it('ignores notes after the host', () => {
    expect(parseHost('10.1.1.1 (via VPN)')).toBe('10.1.1.1')
  })
})

describe('connection outputs', () => {
  it('builds the TeamViewer link', () => {
    expect(teamViewerUrl('123456789')).toBe('teamviewer10://control?device=123456789')
  })

  it('builds the NetBird launcher link and drops unsafe values', () => {
    expect(netbirdLaunchUrl({ profile: 'acme-hq', host: '100.64.0.10', user: 'ACME\\admin' }))
      .toBe('ds-netbird://connect?profile=acme-hq&host=100.64.0.10&user=ACME%5Cadmin')
    expect(netbirdLaunchUrl({ profile: 'a b', host: 'x&calc.exe' })).toBeNull()
    expect(netbirdLaunchUrl({ host: 'jump01.netbird.cloud' })).toBe('ds-netbird://connect?host=jump01.netbird.cloud')
    expect(netbirdLaunchUrl({ host: '10.0.0.50:3390' })).toBe('ds-netbird://connect?host=10.0.0.50%3A3390')
    expect(netbirdLaunchUrl({ host: '10.0.0.50:70000' })).toBeNull()
    expect(netbirdLaunchUrl({ host: '10.0.0.50:' })).toBeNull()
  })

  it('formats how long ago a peer was seen', () => {
    const now = Date.parse('2026-10-14T12:00:00Z')
    expect(formatLastSeen('2026-10-14T11:59:40Z', now)).toBe('just now')
    expect(formatLastSeen('2026-10-14T11:55:00Z', now)).toBe('5 min ago')
    expect(formatLastSeen('2026-10-14T09:00:00Z', now)).toBe('3 h ago')
    expect(formatLastSeen('2026-10-11T12:00:00Z', now)).toBe('3 d ago')
    expect(formatLastSeen('', now)).toBe('')
    expect(formatLastSeen('not a date', now)).toBe('')
  })

  it('writes an .rdp file without a password', () => {
    const file = buildRdpFile({ host: '10.0.0.20', username: 'CORP\\admin' })
    expect(file).toContain('full address:s:10.0.0.20')
    expect(file).toContain('username:s:CORP\\admin')
    expect(file).toContain('prompt for credentials:i:1')
    expect(file.toLowerCase()).not.toContain('password')
  })
})
