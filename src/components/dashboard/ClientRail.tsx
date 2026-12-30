import { useEffect, useRef } from 'react'
import { AlertTriangle, LayoutDashboard, X } from 'lucide-react'
import type { ClientWithItems } from '../../hooks/useCmdbData'
import { categoryLabel } from './categoryIcons'
import AnimatedList from '../ui/AnimatedList'

export default function ClientRail({
  clients,
  totalClients,
  selectedClientId,
  onSelectClient,
  onShowOverview,
  categories,
  categoryFilter,
  onCategoryFilterChange,
  loading,
  open,
  onClose,
}: {
  clients: ClientWithItems[]
  totalClients: number
  selectedClientId: string | null
  onSelectClient: (clientId: string) => void
  onShowOverview: () => void
  categories: string[]
  categoryFilter: string
  onCategoryFilterChange: (value: string) => void
  loading: boolean
  open: boolean
  onClose: () => void
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [open, onClose])

  const filtered = clients.length !== totalClients

  const renderContent = (idPrefix: string) => (
    <nav aria-label="Clients" className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b border-line p-3">
        <button
          type="button"
          onClick={onShowOverview}
          aria-current={selectedClientId === null ? 'page' : undefined}
          className={`flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-sm font-medium transition-colors ${
            selectedClientId === null ? 'bg-accent/15 text-fg' : 'text-muted hover:bg-raised hover:text-fg'
          }`}
        >
          <LayoutDashboard size={15} />
          Overview
        </button>
        <div>
          <label htmlFor={`${idPrefix}-category`} className="field-label">Category</label>
          <select
            id={`${idPrefix}-category`}
            value={categoryFilter}
            onChange={event => onCategoryFilterChange(event.target.value)}
            className="field h-8 cursor-pointer text-[13px]"
          >
            {categories.map(category => (
              <option key={category} value={category}>{category === 'All' ? 'All categories' : categoryLabel(category)}</option>
            ))}
          </select>
        </div>
      </div>

      <p className="flex items-baseline justify-between px-4 pb-1 pt-3 text-xs font-medium text-muted">
        <span>Clients</span>
        <span className="data">{filtered ? `${clients.length} of ${totalClients}` : totalClients}</span>
      </p>

      {loading || clients.length === 0 ? (
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {loading ? (
          Array.from({ length: 8 }).map((_, index) => (
            <li key={index} className="mx-1 my-1 h-8 animate-pulse rounded-control bg-raised/60" />
          ))
        ) : (
          <li className="px-3 py-6 text-center text-sm text-muted">No clients match these filters.</li>
        )}
      </ul>
      ) : (
      <AnimatedList
        as="ul"
        items={clients}
        getKey={client => client.id}
        selectedIndex={clients.findIndex(client => client.id === selectedClientId)}
        onChoose={client => onSelectClient(client.id)}
        optionRole="none"
        className="relative min-h-0 flex-1 overflow-y-auto px-2 pb-3"
        listProps={{
          // Up and down move to the previous or next client, keeping focus on its button.
          onKeyDown: (event: React.KeyboardEvent<HTMLUListElement>) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-client]')]
            const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
            const next = Math.min(buttons.length - 1, Math.max(0, current + (event.key === 'ArrowDown' ? 1 : -1)))
            if (current < 0 || next === current) return
            event.preventDefault()
            buttons[next].focus()
            buttons[next].click()
          },
        }}
        renderItem={client => {
          const attention = client.summary.critical + client.summary.expiring
          const selected = selectedClientId === client.id
          return (
              <button
                type="button"
                data-client={client.id}
                aria-current={selected ? 'page' : undefined}
                title={client.name}
                className={`group flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-[13px] transition-colors lg:py-1.5 ${
                  selected ? 'font-medium text-fg' : 'text-fg/90 hover:bg-raised'
                }`}
              >
                <span className={`h-4 w-0.5 flex-shrink-0 rounded-full ${selected ? 'bg-accent' : 'bg-transparent'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{client.name}</span>
                {attention > 0 && (
                  <span
                    className={`inline-flex flex-shrink-0 items-center gap-0.5 text-xs font-medium ${client.summary.critical > 0 ? 'text-danger' : 'text-warn'}`}
                    title={`${client.summary.critical} expired, ${client.summary.expiring} expiring`}
                  >
                    <AlertTriangle size={11} aria-hidden="true" />
                    <span className="data">{attention}</span>
                    <span className="sr-only">records need renewal</span>
                  </span>
                )}
                <span className="data w-7 flex-shrink-0 text-right text-muted">{client.items.length}</span>
              </button>
          )
        }}
      />
      )}
    </nav>
  )

  return (
    <>
      <aside className="glass-bar fixed bottom-0 left-0 top-14 z-20 hidden w-[272px] border-r border-line/60 lg:block">
        {renderContent('rail')}
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="modal-backdrop absolute inset-0 bg-scrim" onClick={onClose} />
          <div role="dialog" aria-modal="true" aria-label="Clients" className="modal-surface glass-strong absolute inset-y-0 left-0 flex w-[min(320px,88vw)] flex-col">
            <div className="flex h-14 flex-shrink-0 items-center justify-between border-b border-line px-3">
              <span className="text-sm font-semibold">Clients</span>
              <button ref={closeButtonRef} type="button" onClick={onClose} className="btn-icon" aria-label="Close clients">
                <X size={16} />
              </button>
            </div>
            <div className="min-h-0 flex-1">{renderContent('drawer')}</div>
          </div>
        </div>
      )}
    </>
  )
}
