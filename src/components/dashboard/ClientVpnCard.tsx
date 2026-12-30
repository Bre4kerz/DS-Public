import { useCallback, useEffect, useState } from 'react'
import { Download, MapPin, Pencil, PlugZap, Plus, RefreshCw, ShieldEllipsis } from 'lucide-react'
import { type ClientVpn, type NetbirdPeerStatus, type VpnType, getNetbirdPeerStatus, revealClientVpnPassword, saveClientVpn } from '../../lib/supabase'
import CopyableValue from './CopyableValue'
import Modal, { Notice } from './Modal'
import RevealableSecret from './RevealableSecret'
import StarButton from '../ui/StarButton'
import { NETBIRD_LAUNCHER_SETUP_URL, VPN_LABELS, formatLastSeen, netbirdLaunchUrl } from './connect'

const NO_AUTOFILL = { 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true } as const

function VpnField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="flex-shrink-0 text-xs text-muted">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}

/** Online / offline badge for the jump host, from the NetBird management API. */
function JumpHostStatus({ clientId, jumpHost }: { clientId: string; jumpHost: string }) {
  const [status, setStatus] = useState<NetbirdPeerStatus | null>(null)
  const [checking, setChecking] = useState(false)

  const check = useCallback(async () => {
    setChecking(true)
    setStatus(await getNetbirdPeerStatus(clientId))
    setChecking(false)
  }, [clientId])

  useEffect(() => { void check() }, [check, jumpHost])

  let dot = 'bg-muted/60'
  let label = 'Checking…'
  let title = 'Asking NetBird for this peer'
  if (!checking && status) {
    if (status.state === 'online') {
      dot = 'bg-ok'; label = 'Online'
      title = `${status.name} (${status.ip}) is connected to NetBird`
    } else if (status.state === 'offline') {
      dot = 'bg-danger'
      const seen = formatLastSeen(status.lastSeen)
      label = seen ? `Offline · seen ${seen}` : 'Offline'
      title = `${status.name} (${status.ip}) is not connected to NetBird`
    } else if (status.state === 'not_found') {
      dot = 'bg-warn'; label = 'Not in NetBird'
      title = `No NetBird peer matches "${status.host}". Use the peer's NetBird IP (100.x) or name.`
    } else if (status.state === 'error') {
      dot = 'bg-muted/60'; label = 'Status unavailable'; title = status.message
    } else {
      return null
    }
  }

  const peer = !checking && (status?.state === 'online' || status?.state === 'offline') ? status : null
  const location = peer ? [peer.city, peer.countryCode].filter(Boolean).join(', ') : ''

  return (
    <>
      <span className="inline-flex items-center gap-1.5 text-xs text-muted" title={title}>
        <span className={`h-2 w-2 flex-shrink-0 rounded-full ${dot} ${checking ? 'animate-pulse' : ''}`} aria-hidden="true" />
        <span className={status?.state === 'online' && !checking ? 'text-ok' : ''}>{label}</span>
        <button type="button" onClick={() => void check()} disabled={checking} className="rounded p-0.5 hover:bg-raised hover:text-fg disabled:opacity-50" aria-label="Check jump host status again">
          <RefreshCw size={11} className={checking ? 'animate-spin' : ''} />
        </button>
      </span>
      {peer?.publicIp && (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted" title="Public IP the jump host last connected from">
          Public IP <CopyableValue value={peer.publicIp} label="public IP" />
        </span>
      )}
      {location && (
        <span className="inline-flex items-center gap-1 text-xs text-muted" title="Location NetBird resolves for the public IP">
          <MapPin size={12} aria-hidden="true" />
          <span className="text-fg">{location}</span>
        </span>
      )}
      {peer?.version && (
        <span className="text-xs text-muted" title={`NetBird agent on ${peer.name}${peer.os ? ` (${peer.os})` : ''}`}>
          Agent <span className="data text-fg">v{peer.version.replace(/^v/i, '')}</span>
        </span>
      )}
    </>
  )
}

function EditVpnModal({ clientId, clientName, current, onClose, onSaved }: {
  clientId: string
  clientName: string
  current: ClientVpn | null
  onClose: () => void
  onSaved: () => void
}) {
  const [vpnType, setVpnType] = useState<VpnType | ''>(current?.vpnType ?? '')
  const [gateway, setGateway] = useState(current?.gateway ?? '')
  const [profileName, setProfileName] = useState(current?.profileName ?? '')
  const [username, setUsername] = useState(current?.username ?? '')
  const [notes, setNotes] = useState(current?.notes ?? '')
  const [jumpHost, setJumpHost] = useState(current?.jumpHost ?? '')
  const [password, setPassword] = useState('')
  const [clearPassword, setClearPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await saveClientVpn(clientId, {
        vpnType: vpnType || null,
        gateway,
        profileName,
        username,
        notes,
        jumpHost: vpnType === 'netbird' ? jumpHost : '',
        password: clearPassword ? '' : password ? password : undefined,
      })
      onSaved()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the VPN')
      setSaving(false)
    }
  }

  return (
    <Modal
      title="VPN access"
      subtitle={clientName}
      icon={<ShieldEllipsis size={16} />}
      closeOnBackdrop={false}
      onClose={() => { if (!saving) onClose() }}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={saving} className="btn btn-primary">
            {saving ? 'Saving…' : vpnType ? 'Save VPN' : 'Remove VPN'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="vpn-type" className="field-label">VPN client</label>
          <select id="vpn-type" value={vpnType} onChange={event => setVpnType(event.target.value as VpnType | '')} className="field cursor-pointer">
            <option value="">No VPN needed</option>
            {(Object.keys(VPN_LABELS) as VpnType[]).map(type => <option key={type} value={type}>{VPN_LABELS[type]}</option>)}
          </select>
          <p className="mt-1 text-xs text-muted">RDP and web consoles of this client ask to connect to this VPN first.</p>
        </div>
        {vpnType && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="vpn-gateway" className="field-label">{vpnType === 'netbird' ? 'Management URL' : 'Gateway / portal'}</label>
                <input id="vpn-gateway" value={gateway} onChange={event => setGateway(event.target.value)} autoComplete="off" placeholder="vpn.client.com:10443" className="field font-mono" />
              </div>
              <div>
                <label htmlFor="vpn-profile" className="field-label">{vpnType === 'netbird' ? 'NetBird profile name' : 'Connection profile'}</label>
                <input id="vpn-profile" value={profileName} onChange={event => setProfileName(event.target.value)} autoComplete="off" placeholder={vpnType === 'netbird' ? 'acme' : 'Client HQ'} className="field font-mono" />
                {vpnType === 'netbird' && <p className="mt-1 text-xs text-muted">Exact name shown by `netbird profile list`. Letters, numbers, dot, dash and underscore.</p>}
              </div>
            </div>
            {vpnType === 'netbird' && (
              <div>
                <label htmlFor="vpn-jump" className="field-label">Jump host (NetBird IP or name, optional :port)</label>
                <input id="vpn-jump" value={jumpHost} onChange={event => setJumpHost(event.target.value.trim())} autoComplete="off" placeholder="10.0.0.50, 10.0.0.50:3390 or jump01.netbird.cloud" className="field font-mono" />
                <p className="mt-1 text-xs text-muted">Add :port if Remote Desktop listens on another port. Connect opens Remote Desktop to this peer; you hop to the target server from there.</p>
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="vpn-user" className="field-label">User</label>
                <input id="vpn-user" value={username} onChange={event => setUsername(event.target.value)} autoComplete="off" {...NO_AUTOFILL} className="field font-mono" />
              </div>
              <div>
                <label htmlFor="vpn-password" className="field-label">Password</label>
                <input
                  id="vpn-password"
                  type="password"
                  value={password}
                  onChange={event => { setPassword(event.target.value); setClearPassword(false) }}
                  autoComplete="new-password"
                  {...NO_AUTOFILL}
                  placeholder={current?.hasPassword ? 'Leave empty to keep the current one' : ''}
                  disabled={clearPassword}
                  className="field font-mono disabled:opacity-50"
                />
                {current?.hasPassword && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-muted">
                    <input type="checkbox" checked={clearPassword} onChange={event => { setClearPassword(event.target.checked); if (event.target.checked) setPassword('') }} />
                    Remove stored password
                  </label>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="vpn-notes" className="field-label">Notes</label>
              <textarea id="vpn-notes" value={notes} onChange={event => setNotes(event.target.value)} rows={2} placeholder="MFA with FortiToken, split tunnel, who to ask for access" className="field resize-none" />
            </div>
            <p className="text-xs text-muted">The password is stored encrypted in Supabase Vault. Every reveal and change is recorded in the audit log.</p>
          </>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </Modal>
  )
}

export default function ClientVpnCard({ clientId, clientName, vpn, loading, error, canEdit, onSaved, onRetry, rdpUsername }: {
  clientId: string
  clientName: string
  vpn: ClientVpn | null
  loading: boolean
  error: string
  canEdit: boolean
  onSaved: () => void
  onRetry: () => void
  rdpUsername?: string
}) {
  const [editing, setEditing] = useState(false)

  const launchUrl = vpn?.vpnType === 'netbird'
    ? netbirdLaunchUrl({ profile: vpn.profileName, host: vpn.jumpHost, user: rdpUsername })
    : null

  if (loading) return <div className="h-11 animate-pulse rounded-control bg-raised/60" aria-hidden="true" />

  if (error) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        Couldn't load VPN access: {error}
        <button type="button" onClick={onRetry} className="font-medium text-accent hover:underline">Retry</button>
      </p>
    )
  }

  if (!vpn && !canEdit) return null

  return (
    <>
      {/* Details wrap on the left; Connect, Launcher and Edit keep a fixed spot on the right. */}
      <div className="flex items-start gap-3 border-t border-line pt-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-fg">
          <ShieldEllipsis size={14} className="text-muted" aria-hidden="true" />
          VPN access
        </span>
        {!vpn ? (
          <span className="text-xs text-muted">No VPN registered. RDP connects directly.</span>
        ) : (
          <>
            <VpnField label="Client"><span className="text-[13px] font-medium text-fg">{VPN_LABELS[vpn.vpnType]}</span></VpnField>
            {vpn.gateway && <VpnField label="Gateway"><CopyableValue value={vpn.gateway} label="gateway" /></VpnField>}
            {vpn.profileName && <VpnField label="Profile"><span className="text-[13px] text-fg">{vpn.profileName}</span></VpnField>}
            {vpn.jumpHost && (
              <VpnField label="Jump host">
                <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <CopyableValue value={vpn.jumpHost} label="jump host" />
                  {vpn.vpnType === 'netbird' && <JumpHostStatus clientId={clientId} jumpHost={vpn.jumpHost} />}
                </span>
              </VpnField>
            )}
            {vpn.username && <VpnField label="User"><CopyableValue value={vpn.username} label="VPN user" /></VpnField>}
            <VpnField label="Password">
              <RevealableSecret label="VPN password" hasValue={vpn.hasPassword} reveal={() => revealClientVpnPassword(clientId)} resetKey={clientId} />
            </VpnField>
          </>
        )}
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
        {launchUrl && (
          <span className="flex items-center gap-1">
            <StarButton as="a" href={launchUrl} className="h-7 px-2.5 text-xs" title="Connect NetBird and open Remote Desktop to the jump host">
              <PlugZap size={13} />
              Connect
            </StarButton>
            <a href={NETBIRD_LAUNCHER_SETUP_URL} download className="btn btn-ghost h-7 px-2 text-xs" title="One-time setup on each technician's PC">
              <Download size={13} />
              Launcher
            </a>
          </span>
        )}
        {canEdit && (
          <button type="button" onClick={() => setEditing(true)} className="btn btn-ghost h-7 px-2 text-xs" title={vpn ? 'Edit VPN access' : 'Add VPN access'}>
            {vpn ? <Pencil size={13} /> : <Plus size={13} />}
            {vpn ? 'Edit' : 'Add'}
          </button>
        )}
        </div>
      </div>
      {vpn?.notes && <p className="-mt-2 px-1 text-xs text-muted">{vpn.notes}</p>}
      {editing && (
        <EditVpnModal
          clientId={clientId}
          clientName={clientName}
          current={vpn}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); onSaved() }}
        />
      )}
    </>
  )
}
