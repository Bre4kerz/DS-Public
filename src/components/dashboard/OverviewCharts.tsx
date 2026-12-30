import { useMemo, useRef, useState, type ReactNode } from 'react'
import { type CmdbItem, getDaysUntilExpiration } from '../../lib/supabase'
import type { ClientWithItems } from '../../hooks/useCmdbData'
import { categoryIcon, categoryLabel } from './categoryIcons'

/*
  Chart conventions (dataviz skill): thin bars under their label and value,
  2px surface gap between stacked segments, values in text colors,
  status fills only for status, a legend for 2+ series, a hover/focus tooltip
  per mark and an equivalent table for screen readers.
*/

type Tip = { x: number; y: number; content: ReactNode }

function useTooltip() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<Tip | null>(null)

  const show = (target: HTMLElement, content: ReactNode, clientX?: number) => {
    const box = containerRef.current?.getBoundingClientRect()
    const rect = target.getBoundingClientRect()
    if (!box) return
    const x = (clientX ?? rect.left + rect.width / 2) - box.left
    setTip({ x: Math.min(Math.max(x, 80), box.width - 80), y: rect.top - box.top, content })
  }

  const tooltip = tip && (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-fg shadow-overlay"
      style={{ left: tip.x, top: tip.y - 6 }}
    >
      {tip.content}
    </div>
  )

  return { containerRef, show, hide: () => setTip(null), tooltip }
}

const WINDOWS = [
  { key: 'expired', label: 'Expired', fill: 'bg-chart-danger', test: (d: number) => d < 0 },
  { key: '0-30', label: '0-30 days', fill: 'bg-chart-warn', test: (d: number) => d >= 0 && d <= 30 },
  { key: '31-60', label: '31-60 days', fill: 'bg-chart-neutral', test: (d: number) => d > 30 && d <= 60 },
  { key: '61-90', label: '61-90 days', fill: 'bg-chart-neutral/80', test: (d: number) => d > 60 && d <= 90 },
  { key: '91-180', label: '91-180 days', fill: 'bg-chart-neutral/60', test: (d: number) => d > 90 && d <= 180 },
  { key: '181-365', label: '181-365 days', fill: 'bg-chart-neutral/40', test: (d: number) => d > 180 && d <= 365 },
] as const

export function ExpirationWindowsChart({ items }: { items: CmdbItem[] }) {
  const { containerRef, show, hide, tooltip } = useTooltip()
  const rows = useMemo(() => {
    const days = items
      .filter(item => !item.expiration_not_required)
      .map(item => getDaysUntilExpiration(item.expiration_date))
      .filter((value): value is number => value !== null)
    return WINDOWS.map(window => ({ ...window, count: days.filter(window.test).length }))
  }, [items])

  return (
    <figure className="p-5">
      <figcaption className="mb-1 text-[14px] font-semibold text-fg">Expirations by window</figcaption>
      <p className="mb-4 text-xs text-muted">Records with an expiration date, grouped by days left.</p>
      <div ref={containerRef} className="relative" onMouseLeave={hide} aria-hidden="true">
        {/* One bar for the total, split by window. The numbers below double as its legend. */}
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-[4px]">
          {rows.filter(row => row.count > 0).map(row => (
            <span
              key={row.key}
              onMouseMove={event => show(event.currentTarget, <><span className="font-medium">{row.label}</span>: <span className="data">{row.count}</span> {row.count === 1 ? 'record' : 'records'}</>, event.clientX)}
              className={`min-w-1 ${row.fill}`}
              style={{ flex: `${row.count} 1 0` }}
            />
          ))}
        </div>
        <div className="mt-5 grid grid-cols-6 gap-1.5">
          {rows.map(row => (
            <div key={row.key}>
              <span className={`flex items-center gap-1.5 text-xl font-semibold leading-none ${row.count ? 'text-fg' : 'text-muted'}`}>
                {row.count > 0 && <span className={`h-2 w-2 rounded-sm ${row.fill}`} />}
                {row.count}
              </span>
              <span className="mt-1.5 block whitespace-nowrap text-xs tracking-tight text-muted">{row.label.replace(' days', 'd')}</span>
            </div>
          ))}
        </div>
        {tooltip}
      </div>
      <table className="sr-only">
        <caption>Expirations by window</caption>
        <thead><tr><th>Window</th><th>Records</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.key}><td>{row.label}</td><td>{row.count}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

/*
  Records per category. A single measure, so one color and no legend.
*/
export function CategoryBreakdownChart({ items, onSelectCategory }: {
  items: CmdbItem[]
  onSelectCategory: (category: string) => void
}) {
  const rows = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of items) {
      if (!item.category) continue
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    }
    return [...counts.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
  }, [items])
  const max = Math.max(1, ...rows.map(row => row.count))

  return (
    <figure className="p-5">
      <figcaption className="mb-1 text-[14px] font-semibold text-fg">Records by category</figcaption>
      <p className="mb-4 text-xs text-muted">Select a category to filter the client list.</p>
      <div className="grid gap-y-0.5">
        {rows.map(row => {
          const Icon = categoryIcon(row.category)
          return (
            <button
              key={row.category}
              type="button"
              onClick={() => onSelectCategory(row.category)}
              aria-label={`${categoryLabel(row.category)}: ${row.count} records. Filter clients`}
              className="-mx-1.5 grid gap-1.5 rounded-control px-1.5 py-1.5 text-left transition-colors hover:bg-raised/60"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon size={14} className="flex-shrink-0 text-muted" aria-hidden="true" />
                <span className="flex-1 truncate text-[13px] text-fg">{categoryLabel(row.category)}</span>
                <span className="text-[13px] font-semibold text-fg">{row.count}</span>
              </span>
              <span className="h-[3px] bg-accent" style={{ width: `${(row.count / max) * 100}%` }} />
            </button>
          )
        })}
      </div>
      <table className="sr-only">
        <caption>Records by category</caption>
        <thead><tr><th>Category</th><th>Records</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.category}><td>{categoryLabel(row.category)}</td><td>{row.count}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

export function ClientAttentionChart({ clients, onSelectClient, limit = 8 }: {
  clients: ClientWithItems[]
  onSelectClient: (clientId: string) => void
  limit?: number
}) {
  const { containerRef, show, hide, tooltip } = useTooltip()
  const rows = useMemo(() => clients
    .map(client => ({ id: client.id, name: client.name, expired: client.summary.critical, expiring: client.summary.expiring }))
    .filter(row => row.expired + row.expiring > 0)
    .sort((a, b) => (b.expired + b.expiring) - (a.expired + a.expiring) || b.expired - a.expired || a.name.localeCompare(b.name))
    .slice(0, limit), [clients, limit])
  const max = Math.max(1, ...rows.map(row => row.expired + row.expiring))

  const tipContent = (row: typeof rows[number]) => (
    <>
      <span className="block font-medium">{row.name}</span>
      <span className="block text-muted">Expired <span className="data text-fg">{row.expired}</span>, expiring in 30 days <span className="data text-fg">{row.expiring}</span></span>
    </>
  )

  return (
    <figure className="p-5">
      <figcaption className="mb-1 text-[14px] font-semibold text-fg">Clients that need attention</figcaption>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span>Most expired and expiring records.</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-chart-danger" />Expired</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-chart-warn" />Expiring in 30 days</span>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No client has expired or expiring records.</p>
      ) : (
        <div ref={containerRef} className="relative -mx-1.5 gap-x-10 sm:columns-2" onMouseLeave={hide}>
          {rows.map(row => {
            const total = row.expired + row.expiring
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => onSelectClient(row.id)}
                onMouseMove={event => show(event.currentTarget, tipContent(row), event.clientX)}
                onFocus={event => show(event.currentTarget, tipContent(row))}
                onBlur={hide}
                aria-label={`${row.name}: ${row.expired} expired, ${row.expiring} expiring. Open client`}
                className="grid w-full break-inside-avoid gap-1.5 rounded-control px-1.5 py-2 text-left transition-colors hover:bg-raised/60"
              >
                <span className="flex items-baseline gap-3 text-[13px] text-fg">
                  <span className="flex-1 truncate" title={row.name}>{row.name}</span>
                  <span className="font-semibold">{total}</span>
                </span>
                <span className="flex h-[3px] gap-0.5" style={{ width: `${(total / max) * 100}%` }}>
                  {row.expired > 0 && <span className="bg-chart-danger" style={{ flex: row.expired }} />}
                  {row.expiring > 0 && <span className="bg-chart-warn" style={{ flex: row.expiring }} />}
                </span>
              </button>
            )
          })}
          {tooltip}
        </div>
      )}
      <table className="sr-only">
        <caption>Clients that need attention</caption>
        <thead><tr><th>Client</th><th>Expired</th><th>Expiring in 30 days</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><td>{row.name}</td><td>{row.expired}</td><td>{row.expiring}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}
