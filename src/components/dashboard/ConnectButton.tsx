import { useState } from 'react'
import { Download, ExternalLink, Monitor, MonitorSmartphone, PlugZap, ShieldEllipsis } from 'lucide-react'
import { type ClientVpn, type CmdbItem, revealClientVpnPassword } from '../../lib/supabase'
import CopyableValue from './CopyableValue'
import Modal from './Modal'
import RevealableSecret from './RevealableSecret'
import { NETBIRD_LAUNCHER_SETUP_URL, VPN_LABELS, buildRdpFile, detectConnection, downloadRdpFile, netbirdLaunchUrl, teamViewerUrl, type Connection } from './connect'

const LABELS: Record<Connection['kind'], string> = {
  teamviewer: 'TeamViewer',
  rdp: 'RDP',
  web: 'Console',
}

function launch(connection: Connection, item: CmdbItem, rdpUsername?: string) {
  if (connection.kind === 'teamviewer') {
    window.location.href = teamViewerUrl(connection.id)
  } else if (connection.kind === 'rdp') {
    downloadRdpFile(item.name || connection.host, buildRdpFile({ host: connection.host, username: rdpUsername }))
  } else {
    window.open(connection.url, '_blank', 'noopener,noreferrer')
  }
}

/** Opens TeamViewer, downloads an .rdp file or opens a web console for a record. */
export default function ConnectButton({ item, clientId, vpn, rdpUsername }: {
  item: CmdbItem
  clientId: string
  vpn: ClientVpn | null
  rdpUsername?: string
}) {
  const [showVpn, setShowVpn] = useState(false)
  const connection = detectConnection(item)
  if (!connection) return null

  // TeamViewer reaches the device through its own network; RDP and consoles use internal addresses.
  const needsVpn = connection.kind !== 'teamviewer' && vpn !== null
  const target = connection.kind === 'teamviewer' ? connection.id : connection.host
  // NetBird clients are reached through one jump host; the local launcher connects and opens RDP to it.
  const netbirdUrl = needsVpn && vpn?.vpnType === 'netbird'
    ? netbirdLaunchUrl({ profile: vpn.profileName, host: vpn.jumpHost, user: rdpUsername })
    : null
  const Icon = connection.kind === 'teamviewer' ? MonitorSmartphone : connection.kind === 'rdp' ? Monitor : ExternalLink
  const title = connection.kind === 'teamviewer'
    ? `Open TeamViewer with ID ${connection.id}`
    : connection.kind === 'rdp'
      ? `Download an RDP file for ${connection.host}`
      : `Open the console at ${connection.host}`

  return (
    <>
      <button
        type="button"
        onClick={() => (needsVpn ? setShowVpn(true) : launch(connection, item, rdpUsername))}
        className="btn h-7 px-2 text-xs"
        title={title}
        aria-label={`${title}${needsVpn ? ' (requires VPN)' : ''}`}
      >
        <Icon size={13} className="text-muted" />
        {LABELS[connection.kind]}
        {needsVpn && <ShieldEllipsis size={12} className="text-muted" aria-hidden="true" />}
      </button>

      {showVpn && vpn && netbirdUrl && (
        <Modal
          title="Connect through NetBird"
          subtitle={`Profile ${vpn.profileName || '(current)'}, jump host ${vpn.jumpHost || 'not set'}`}
          icon={<PlugZap size={16} />}
          onClose={() => setShowVpn(false)}
          footer={
            <>
              <a href={NETBIRD_LAUNCHER_SETUP_URL} download className="btn btn-ghost mr-auto" title="One-time setup on each technician's PC">
                <Download size={14} />
                Get the launcher
              </a>
              <button type="button" onClick={() => setShowVpn(false)} className="btn">Cancel</button>
              <a href={netbirdUrl} autoFocus onClick={() => setShowVpn(false)} className="btn btn-primary">
                <PlugZap size={14} />
                Connect NetBird{vpn.jumpHost ? ' and open jump host' : ''}
              </a>
            </>
          }
        >
          <ol className="list-decimal space-y-2 pl-5 text-sm text-fg">
            <li>NetBird switches to the <span className="font-medium">{vpn.profileName || 'current'}</span> profile and connects.</li>
            {vpn.jumpHost
              ? <li>Remote Desktop opens on the jump host <span className="data">{vpn.jumpHost}</span>.</li>
              : <li>No jump host is registered for this client yet; add it in VPN access to open RDP automatically.</li>}
            <li>From the jump host, connect to <span className="font-medium">{item.name}</span>:</li>
          </ol>
          <div className="mt-2 pl-5"><CopyableValue value={target} label="target address" /></div>
          <p className="mt-4 text-xs text-muted">
            Needs the DS NetBird launcher installed once on this PC. Your browser may ask to allow opening it.
          </p>
        </Modal>
      )}

      {showVpn && vpn && !netbirdUrl && (
        <Modal
          title="Connect to the VPN first"
          subtitle={`${item.name} is at ${target}, inside the client network.`}
          icon={<ShieldEllipsis size={16} />}
          onClose={() => setShowVpn(false)}
          footer={
            <>
              <button type="button" onClick={() => setShowVpn(false)} className="btn">Cancel</button>
              <button
                type="button"
                autoFocus
                onClick={() => { launch(connection, item, rdpUsername); setShowVpn(false) }}
                className="btn btn-primary"
              >
                <Icon size={14} />
                {connection.kind === 'rdp' ? "I'm connected, download .rdp" : "I'm connected, open console"}
              </button>
            </>
          }
        >
          <p className="text-sm text-fg">
            Open <span className="font-semibold">{VPN_LABELS[vpn.vpnType]}</span> and connect before continuing.
          </p>
          <dl className="mt-4 grid grid-cols-[110px_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 text-sm">
            {vpn.gateway && (<><dt className="text-xs text-muted">{vpn.vpnType === 'netbird' ? 'Management URL' : 'Gateway'}</dt><dd><CopyableValue value={vpn.gateway} label="gateway" /></dd></>)}
            {vpn.profileName && (<><dt className="text-xs text-muted">Profile</dt><dd className="text-fg">{vpn.profileName}</dd></>)}
            {vpn.username && (<><dt className="text-xs text-muted">User</dt><dd><CopyableValue value={vpn.username} label="VPN user" /></dd></>)}
            {vpn.hasPassword && (
              <>
                <dt className="text-xs text-muted">Password</dt>
                <dd><RevealableSecret label="VPN password" hasValue reveal={() => revealClientVpnPassword(clientId)} resetKey={clientId} /></dd>
              </>
            )}
          </dl>
          {vpn.notes && <p className="mt-4 rounded-control border border-line bg-bg/50 px-3 py-2 text-xs text-muted">{vpn.notes}</p>}
          {connection.kind === 'rdp' && (
            <p className="mt-4 text-xs text-muted">
              The .rdp file opens Remote Desktop{rdpUsername ? <> as <span className="data text-fg">{rdpUsername}</span></> : ''}. Windows asks for the password; it is never saved in the file.
            </p>
          )}
        </Modal>
      )}
    </>
  )
}
