import { useMemo, useState } from 'react'
import { ChevronDown, ClipboardList, RefreshCw, Search } from 'lucide-react'
import Modal, { Notice } from '../Modal'
import { formatDateTime } from '../../../lib/format'

export type AuditLog = {
  id: number
  occurred_at: string
  actor_email: string | null
  event_type: 'authentication' | 'data_change' | 'security'
  action: string
  entity_type: string | null
  entity_id: string | null
  entity_name: string | null
  summary: string
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  metadata: Record<string, unknown>
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  insert: 'Created',
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
  access: 'Accessed',
  reveal: 'Revealed',
  login: 'Signed in',
  logout: 'Signed out',
}

const AUDIT_ENTITY_LABELS: Record<string, string> = {
  cmdb_credential_access_log: 'Credential access',
  cmdb_items: 'CMDB record',
  cmdb_clients: 'Client',
  cmdb_client_domain_credentials: 'Client domain credentials',
  cmdb_user_roles: 'User role',
  cmdb_role_permissions: 'Role permission',
}

const EVENT_LABELS: Record<AuditLog['event_type'], string> = {
  authentication: 'Sign-in',
  data_change: 'Data change',
  security: 'Security',
}

const formatAuditEntity = (entityType: string | null) => {
  if (!entityType) return 'Session'
  if (AUDIT_ENTITY_LABELS[entityType]) return AUDIT_ENTITY_LABELS[entityType]
  const label = entityType.replace(/^cmdb_/, '').replace(/_/g, ' ').trim()
  return label ? `${label.charAt(0).toUpperCase()}${label.slice(1)}` : 'Record'
}

const getAuditPresentation = (log: AuditLog) => {
  const normalizedAction = log.action.toLowerCase()
  const action = AUDIT_ACTION_LABELS[normalizedAction] ??
    `${log.action.charAt(0).toUpperCase()}${log.action.slice(1).replace(/_/g, ' ')}`
  const entity = formatAuditEntity(log.entity_type)
  const normalizedSummary = log.summary.trim().toLowerCase()
  const isGeneratedSummary = normalizedSummary.startsWith(`${normalizedAction} on `) && normalizedSummary.includes(':')
  const isCredentialAccess = log.entity_type === 'cmdb_credential_access_log'
  const title = isGeneratedSummary
    ? isCredentialAccess
      ? 'Credential accessed'
      : `${action} ${entity.toLowerCase()}`
    : log.summary

  const entityName = log.entity_name?.trim()
  const context = !isGeneratedSummary
    ? [entity, action].filter(value => !title.toLowerCase().includes(value.toLowerCase())).join(', ')
    : entityName && entityName !== log.entity_id && !/^\d+$/.test(entityName)
      ? entityName
      : ''

  return { title, context }
}

export default function AuditLogsModal({ logs, loading, error, onRefresh, onClose }: {
  logs: AuditLog[]
  loading: boolean
  error: string
  onRefresh: () => void
  onClose: () => void
}) {
  const [search, setSearch] = useState('')
  const [eventFilter, setEventFilter] = useState('all')
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return logs.filter(log => {
      if (eventFilter !== 'all' && log.event_type !== eventFilter) return false
      if (!query) return true
      return [log.actor_email, log.action, log.entity_type, log.entity_name, log.summary]
        .some(value => value?.toLowerCase().includes(query))
    })
  }, [logs, search, eventFilter])

  return (
    <Modal
      title="Audit log"
      subtitle="Kept for 15 days. Showing the latest 500 events."
      icon={<ClipboardList size={16} />}
      size="2xl"
      onClose={onClose}
      bodyClassName="p-0"
      toolbar={
        <div className="grid gap-2 sm:grid-cols-[1fr_200px_auto]">
          <div className="field-box">
            <Search size={14} className="text-muted" aria-hidden="true" />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search user, action, client or record"
              aria-label="Search audit log"
              className="w-full bg-transparent text-sm text-fg outline-none"
            />
          </div>
          <select value={eventFilter} onChange={event => setEventFilter(event.target.value)} aria-label="Event type" className="field cursor-pointer">
            <option value="all">All event types</option>
            <option value="authentication">Sign-ins</option>
            <option value="data_change">Data changes</option>
            <option value="security">Security and roles</option>
          </select>
          <button type="button" onClick={onRefresh} disabled={loading} className="btn h-9">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="flex justify-center py-12"><RefreshCw size={18} className="animate-spin text-muted" /></div>
      ) : error ? (
        <div className="p-5"><Notice tone="danger">{error}</Notice></div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">No events match these filters.</p>
      ) : (
        <ul className="divide-y divide-line">
          {filtered.map(log => {
            const isExpanded = expandedId === log.id
            const presentation = getAuditPresentation(log)
            return (
              <li key={log.id}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : log.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full flex-col gap-1 px-5 py-3 text-left transition-colors hover:bg-raised/50 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className="font-medium text-muted">{EVENT_LABELS[log.event_type] ?? log.event_type}</span>
                      <span className="truncate text-fg/90" title={log.actor_email ?? 'System'}>{log.actor_email ?? 'System'}</span>
                    </span>
                    <span className="mt-0.5 block break-words text-sm font-medium text-fg">{presentation.title}</span>
                    {presentation.context && <span className="block break-words text-xs text-muted">{presentation.context}</span>}
                  </span>
                  <span className="flex flex-shrink-0 items-center gap-2 text-xs text-muted">
                    <time className="data" dateTime={log.occurred_at}>{formatDateTime(log.occurred_at)}</time>
                    <ChevronDown size={14} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                  </span>
                </button>
                {isExpanded && (
                  <div className="grid gap-3 bg-bg/60 px-5 py-3 lg:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-muted">Previous values</p>
                      <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-control border border-line bg-surface p-3 font-mono text-[11.5px] text-fg">
                        {log.old_data ? JSON.stringify(log.old_data, null, 2) : 'No previous values'}
                      </pre>
                    </div>
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-muted">New values and metadata</p>
                      <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-control border border-line bg-surface p-3 font-mono text-[11.5px] text-fg">
                        {JSON.stringify(log.new_data ?? log.metadata ?? {}, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}
