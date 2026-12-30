import { Mail, RefreshCw, Send } from 'lucide-react'
import type { CmdbItem } from '../../../lib/supabase'
import type { ClientWithItems } from '../../../hooks/useCmdbData'
import Modal, { Notice } from '../Modal'
import { formatDateTime } from '../../../lib/format'

export type AlertSettingsForm = {
  enabled: boolean
  thresholds: string
  recipients: string
  escalation_recipients: string
  from_email: string
}

export type ExpirationNotification = {
  id: number
  source: 'expiration' | 'renewal'
  item_id: string | null
  notification_type: string
  detail: string
  recipient: string
  status: 'sent' | 'failed'
  error: string | null
  sent_at: string
}

const SUCCESS_MESSAGES = ['Settings saved.', 'No new notifications to send.']

export function AlertSettingsModal({ settings, onChange, message, saving, sending, onSave, onSendNow, onShowHistory, onClose }: {
  settings: AlertSettingsForm
  onChange: (update: Partial<AlertSettingsForm>) => void
  message: string
  saving: boolean
  sending: boolean
  onSave: () => void
  onSendNow: () => void
  onShowHistory: () => void
  onClose: () => void
}) {
  const success = SUCCESS_MESSAGES.includes(message) || message.startsWith('Send complete:')
  return (
    <Modal
      title="Expiration email alerts"
      closeOnBackdrop={false}
      icon={<Mail size={16} />}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onShowHistory} className="btn btn-ghost mr-auto">Delivery history</button>
          <button type="button" onClick={onSendNow} disabled={sending || saving} className="btn" title="Check now using the saved settings">
            {sending ? <RefreshCw size={13} className="animate-spin" /> : <Send size={13} />}
            {sending ? 'Sending…' : 'Send now'}
          </button>
          <button type="button" onClick={onSave} disabled={saving || sending} className="btn btn-primary">
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="flex items-start justify-between gap-4 rounded-control border border-line bg-bg/60 px-3 py-2.5">
          <span>
            <span className="block text-sm font-medium text-fg">Send scheduled emails</span>
            <span className="block text-xs text-muted">The cron job must also be active in Supabase.</span>
          </span>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={event => onChange({ enabled: event.target.checked })}
            className="mt-1 h-4 w-4"
          />
        </label>
        <div>
          <label htmlFor="alert-sender" className="field-label">Sender</label>
          <input
            id="alert-sender"
            value={settings.from_email}
            onChange={event => onChange({ from_email: event.target.value })}
            placeholder="CMDB Alerts <alerts@example.com>"
            className="field"
          />
        </div>
        <div>
          <label htmlFor="alert-recipients" className="field-label">Recipients</label>
          <textarea
            id="alert-recipients"
            value={settings.recipients}
            onChange={event => onChange({ recipients: event.target.value })}
            rows={4}
            placeholder={'admin@example.com\nrenewals@example.com'}
            className="field resize-none font-mono text-[13px]"
          />
          <p className="mt-1 text-xs text-muted">One address per line, or separated by commas.</p>
        </div>
        <div>
          <label htmlFor="alert-escalation" className="field-label">Escalation recipients</label>
          <textarea
            id="alert-escalation"
            value={settings.escalation_recipients}
            onChange={event => onChange({ escalation_recipients: event.target.value })}
            rows={3}
            placeholder="renewals-manager@example.com"
            className="field resize-none font-mono text-[13px]"
          />
          <p className="mt-1 text-xs text-muted">Receive the 7-day and expired alerts. When empty, the regular recipients get them.</p>
        </div>
        <div>
          <label htmlFor="alert-thresholds" className="field-label">Reminder days before expiration</label>
          <input
            id="alert-thresholds"
            value={settings.thresholds}
            onChange={event => onChange({ thresholds: event.target.value })}
            placeholder="90, 60, 30, 15, 7, 1, 0"
            className="field font-mono"
          />
        </div>
        {message && <Notice tone={success ? 'ok' : 'danger'}>{message}</Notice>}
      </div>
    </Modal>
  )
}

export function NotificationHistoryModal({ notifications, loading, items, clients, canRetry, onRetry, onClose }: {
  notifications: ExpirationNotification[]
  loading: boolean
  items: CmdbItem[]
  clients: ClientWithItems[]
  canRetry: boolean
  onRetry: (notification: ExpirationNotification) => void
  onClose: () => void
}) {
  return (
    <Modal
      title="Email delivery history"
      subtitle={`${notifications.length} recent deliveries`}
      icon={<Mail size={16} />}
      size="xl"
      layer="top"
      onClose={onClose}
      bodyClassName="p-0"
    >
      {loading ? (
        <div className="flex justify-center py-12"><RefreshCw size={18} className="animate-spin text-muted" /></div>
      ) : notifications.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">No deliveries recorded yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {notifications.map(notification => {
            const item = items.find(candidate => candidate.id === notification.item_id)
            const client = clients.find(candidate => candidate.id === item?.client_id)
            const sent = notification.status === 'sent'
            return (
              <li key={`${notification.source}-${notification.id}`} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-fg">
                    {item?.name ?? (notification.item_id ? 'Deleted license' : 'Daily renewal summary')}
                  </p>
                  <p className="truncate text-xs text-muted">{client?.name ?? 'Unknown client'}, {notification.recipient}</p>
                  <p className="mt-1 text-xs text-muted">
                    {notification.detail}. <time className="data" dateTime={notification.sent_at}>{formatDateTime(notification.sent_at)}</time>
                  </p>
                  {notification.error && <p className="mt-1 text-xs text-danger">{notification.error}</p>}
                </div>
                <div className="flex flex-shrink-0 items-center gap-2">
                  <span className={`text-xs font-medium ${sent ? 'text-ok' : 'text-danger'}`}>{sent ? 'Sent' : 'Failed'}</span>
                  {canRetry && (
                    <button type="button" onClick={() => onRetry(notification)} className="btn h-7 px-2 text-xs">Queue resend</button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}
