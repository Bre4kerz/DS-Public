import { useMemo, useState } from 'react'
import { AlertCircle, AlertOctagon, CheckCircle2, Inbox, Info, Search, ShieldAlert } from 'lucide-react'
import type { CmdbItem } from '../../../lib/supabase'
import type { ClientWithItems } from '../../../hooks/useCmdbData'
import Modal from '../Modal'

export type QualityIssue = {
  id: string
  item_id: string | null
  issue_code: string
  severity: 'critical' | 'error' | 'warning'
  field_name: string | null
  message: string
  last_detected_at: string
  resolved_at: string | null
}

export type QualityRule = {
  issue_code: string
  label: string
  enabled: boolean
  severity: 'critical' | 'error' | 'warning'
}

// Expiration owns the status colors; severity reads through icon and label.
const SEVERITY_ICON: Record<QualityIssue['severity'], typeof AlertOctagon> = {
  critical: AlertOctagon,
  error: AlertCircle,
  warning: Info,
}

// Database column names shown to people as the form labels they know.
const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  client_id: 'Client',
  expiration_date: 'Expiration date',
  item_type: 'Type',
  vendor: 'Vendor',
  qty: 'Quantity',
  branch: 'Branch',
  serial: 'Serial / license',
  process: 'Renewal process',
}
const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field.replace(/_/g, ' ')

const SEVERITY_LABEL: Record<QualityIssue['severity'], string> = {
  critical: 'Critical',
  error: 'Error',
  warning: 'Warning',
}

function SeverityLabel({ severity }: { severity: QualityIssue['severity'] }) {
  const Icon = SEVERITY_ICON[severity]
  return (
    <span className="inline-flex flex-shrink-0 items-center gap-1 text-xs font-medium text-fg">
      <Icon size={13} className="text-muted" aria-hidden="true" />
      {SEVERITY_LABEL[severity]}
    </span>
  )
}

export default function QualityIssuesModal({ issues, rules, canConfigure, savingRule, ruleError, onToggleRule, items, clients, onOpenItem, onClose }: {
  issues: QualityIssue[]
  rules: QualityRule[]
  canConfigure: boolean
  savingRule: string | null
  ruleError: string
  onToggleRule: (rule: QualityRule) => void
  items: CmdbItem[]
  clients: ClientWithItems[]
  onOpenItem: (item: CmdbItem) => void
  onClose: () => void
}) {
  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState('all')
  const [showRules, setShowRules] = useState(false)

  const itemsById = useMemo(() => new Map(items.map(item => [item.id, item])), [items])
  const clientsById = useMemo(() => new Map(clients.map(client => [client.id, client])), [clients])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return issues.filter(issue => {
      if (severity !== 'all' && issue.severity !== severity) return false
      const item = issue.item_id ? itemsById.get(issue.item_id) : undefined
      const client = item ? clientsById.get(item.client_id) : undefined
      return !query || [issue.message, issue.issue_code, item?.name, client?.name]
        .some(value => value?.toLowerCase().includes(query))
    })
  }, [issues, search, severity, itemsById, clientsById])

  return (
    <Modal
      title="Data quality issues"
      subtitle={`${issues.length} unresolved`}
      icon={<ShieldAlert size={16} />}
      size="lg"
      onClose={onClose}
      bodyClassName="p-0"
      toolbar={
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_170px]">
            <div className="field-box">
              <Search size={14} className="text-muted" aria-hidden="true" />
              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search client, record or issue"
                aria-label="Search issues"
                className="w-full bg-transparent text-sm text-fg outline-none"
              />
            </div>
            <select value={severity} onChange={event => setSeverity(event.target.value)} aria-label="Severity" className="field cursor-pointer">
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="error">Error</option>
              <option value="warning">Warning</option>
            </select>
          </div>
          {canConfigure && rules.length > 0 && (
            <div>
              <button type="button" onClick={() => setShowRules(value => !value)} className="text-xs font-medium text-accent hover:underline" aria-expanded={showRules}>
                {showRules ? 'Hide validation rules' : 'Validation rules'}
              </button>
              {showRules && (
                <div className="mt-2 grid gap-1 sm:grid-cols-2">
                  {rules.map(rule => (
                    <label key={rule.issue_code} className="flex items-center justify-between gap-3 rounded-control px-2 py-1.5 text-xs text-fg hover:bg-raised">
                      <span className="truncate" title={rule.label}>{rule.label}</span>
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        disabled={savingRule !== null}
                        onChange={() => onToggleRule(rule)}
                        className="h-4 w-4 disabled:cursor-wait disabled:opacity-50"
                      />
                    </label>
                  ))}
                </div>
              )}
              {ruleError && <p className="mt-2 text-xs text-danger">{ruleError}</p>}
            </div>
          )}
        </div>
      }
    >
      {filtered.length === 0 ? (
        <div className="py-12 text-center">
          {issues.length === 0
            ? <CheckCircle2 size={24} className="mx-auto mb-2 text-ok" />
            : <Inbox size={24} className="mx-auto mb-2 text-muted" />}
          <p className="text-sm text-fg">{issues.length === 0 ? 'No unresolved data issues.' : 'No issues match these filters.'}</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {filtered.map(issue => {
            const item = issue.item_id ? itemsById.get(issue.item_id) : undefined
            const client = item ? clientsById.get(item.client_id) : undefined
            return (
              <li key={issue.id}>
                <button
                  type="button"
                  onClick={() => { if (item) onOpenItem(item) }}
                  disabled={!item}
                  className="flex w-full items-start justify-between gap-3 px-5 py-3 text-left transition-colors enabled:hover:bg-raised/50 disabled:cursor-default"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-fg">{item?.name ?? 'Unknown record'}</span>
                    <span className="block text-xs text-muted">{client?.name ?? 'Unknown client'}, {fieldLabel(issue.field_name ?? issue.issue_code)}</span>
                    <span className="mt-1 block text-xs text-fg/90">{issue.message}</span>
                  </span>
                  <SeverityLabel severity={issue.severity} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}
