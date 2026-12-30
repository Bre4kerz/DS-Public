import { useMemo } from 'react'
import { Inbox, Search, X } from 'lucide-react'
import { type CmdbItem, getDaysUntilExpiration, getItemStatus } from '../../../lib/supabase'
import type { ClientWithItems } from '../../../hooks/useCmdbData'
import Modal from '../Modal'
import { categoryLabel } from '../categoryIcons'
import StatusPill from '../StatusPill'

export type StatsKind = 'clients' | 'total' | 'expiring' | 'critical' | 'alerts'

const TITLES: Record<StatsKind, string> = {
  clients: 'Clients',
  total: 'All records',
  expiring: 'Expiring in 30 days',
  critical: 'Expired records',
  alerts: 'Upcoming expirations',
}

const RENDER_LIMIT = 300

export default function StatsListModal({ kind, clients, items, search, onSearchChange, onSelectClient, onOpenItem, onClose }: {
  kind: StatsKind
  clients: ClientWithItems[]
  items: CmdbItem[]
  search: string
  onSearchChange: (value: string) => void
  onSelectClient: (clientId: string) => void
  onOpenItem: (item: CmdbItem) => void
  onClose: () => void
}) {
  const query = search.trim().toLowerCase()
  const clientNames = useMemo(() => new Map(clients.map(client => [client.id, client.name])), [clients])

  const filteredClients = useMemo(
    () => clients.filter(client => !query || client.name.toLowerCase().includes(query)),
    [clients, query],
  )
  const filteredItems = useMemo(
    () => items.filter(item => !query || item.name.toLowerCase().includes(query) ||
      (clientNames.get(item.client_id) ?? '').toLowerCase().includes(query)),
    [items, query, clientNames],
  )
  const count = kind === 'clients' ? clients.length : items.length
  const shown = kind === 'clients' ? filteredClients.length : filteredItems.length

  return (
    <Modal
      title={TITLES[kind]}
      subtitle={query ? `${shown} of ${count}` : `${count} total`}
      size="lg"
      onClose={onClose}
      bodyClassName="p-0"
      toolbar={
        <div className="field-box">
          <Search size={14} className="text-muted" aria-hidden="true" />
          <input
            autoFocus={window.matchMedia('(pointer: fine)').matches}
            type="text"
            value={search}
            onChange={event => onSearchChange(event.target.value)}
            placeholder={kind === 'clients' ? 'Filter clients' : 'Filter by record or client'}
            aria-label="Filter list"
            className="flex-1 bg-transparent text-sm text-fg outline-none"
          />
          {search && (
            <button type="button" onClick={() => onSearchChange('')} className="btn-icon -mr-2 h-7 w-7" aria-label="Clear filter">
              <X size={13} />
            </button>
          )}
        </div>
      }
    >
      {shown === 0 ? (
        <div className="py-12 text-center">
          <Inbox size={22} className="mx-auto mb-2 text-muted" />
          <p className="text-sm text-muted">{query ? 'Nothing matches this filter.' : 'Nothing to show here.'}</p>
        </div>
      ) : kind === 'clients' ? (
        <ul className="divide-y divide-line">
          {filteredClients.slice(0, RENDER_LIMIT).map(client => (
            <li key={client.id}>
              <button
                type="button"
                onClick={() => { onSelectClient(client.id); onClose() }}
                className="flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left transition-colors hover:bg-raised/50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-fg">{client.name}</span>
                  <span className="block text-xs text-muted">{client.items.length} {client.items.length === 1 ? 'record' : 'records'}</span>
                </span>
                <span className="flex flex-shrink-0 items-center gap-3 text-xs font-medium">
                  {client.summary.critical > 0 && <span className="text-danger">{client.summary.critical} expired</span>}
                  {client.summary.expiring > 0 && <span className="text-warn">{client.summary.expiring} expiring</span>}
                  {client.summary.critical === 0 && client.summary.expiring === 0 && <span className="text-muted">Up to date</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-line">
          {filteredItems.slice(0, RENDER_LIMIT).map(item => {
            const days = getDaysUntilExpiration(item.expiration_date)
            const status = getItemStatus(item.expiration_date, item.expiration_not_required)
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => { onClose(); onOpenItem(item) }}
                  className="flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left transition-colors hover:bg-raised/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{item.name}</span>
                    <span className="block truncate text-xs text-muted">{clientNames.get(item.client_id) ?? 'Unknown client'}, {categoryLabel(item.category)}</span>
                  </span>
                  {item.expiration_date && days !== null && !item.expiration_not_required && (
                    <span className="data hidden flex-shrink-0 text-muted sm:inline">
                      {days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`}
                    </span>
                  )}
                  <StatusPill status={status} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {shown > RENDER_LIMIT && (
        <p className="border-t border-line px-5 py-2.5 text-center text-xs text-muted">
          Showing the first {RENDER_LIMIT}. Filter the list to find a specific record.
        </p>
      )}
    </Modal>
  )
}
