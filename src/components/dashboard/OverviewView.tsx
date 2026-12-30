import { AlertTriangle, CheckCircle2, ChevronRight, HeartPulse, XCircle } from 'lucide-react'
import { type CmdbItem, getDaysUntilExpiration, getItemStatus } from '../../lib/supabase'
import type { ClientWithItems } from '../../hooks/useCmdbData'
import { getProcessTracking, isProcessStale } from './processTracking'
import { CategoryBreakdownChart, ClientAttentionChart, ExpirationWindowsChart } from './OverviewCharts'
import CategoryTag from './CategoryTag'
import LiquidGlass from '../glass/LiquidGlass'

type StatsKind = 'clients' | 'total' | 'expiring' | 'critical' | 'alerts'

const THRESHOLDS = [30, 60, 90, 180, 365]
const STATUSES = ['All', 'Expired', 'Expiring']
const ALERT_LIST_LIMIT = 8

function Kpi({ label, value, tone = 'text-fg', onClick }: { label: string; value: number; tone?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn btn-ghost px-2">
      <span className={`font-semibold ${tone}`}>{value.toLocaleString('en-US')}</span>
      {label}
    </button>
  )
}

export default function OverviewView({
  clients,
  allItems,
  stats,
  qualityIssueCount,
  canViewQuality,
  canViewAlerts,
  canViewHealth,
  expiringItems,
  alertThreshold,
  onAlertThresholdChange,
  alertStatus,
  onAlertStatusChange,
  onOpenStats,
  onOpenQuality,
  onOpenHealth,
  onSelectClient,
  onSelectCategory,
  onNavigateToItem,
  loading,
}: {
  clients: ClientWithItems[]
  allItems: CmdbItem[]
  stats: { clients: number; total: number; expiring: number; critical: number }
  qualityIssueCount: number
  canViewQuality: boolean
  canViewAlerts: boolean
  canViewHealth: boolean
  expiringItems: CmdbItem[]
  alertThreshold: number
  onAlertThresholdChange: (days: number) => void
  alertStatus: string
  onAlertStatusChange: (status: string) => void
  onOpenStats: (kind: StatsKind) => void
  onOpenQuality: () => void
  onOpenHealth: () => void
  onSelectClient: (clientId: string) => void
  onSelectCategory: (category: string) => void
  onNavigateToItem: (item: CmdbItem) => void
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-[76px] animate-pulse rounded-panel bg-raised/60" />
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="h-64 animate-pulse rounded-panel bg-raised/60" />
          <div className="h-64 animate-pulse rounded-panel bg-raised/60" />
        </div>
      </div>
    )
  }

  const attention = stats.critical + stats.expiring
  const clientNames = new Map(clients.map(client => [client.id, client.name]))

  return (
    <LiquidGlass className="overflow-hidden" refract={false} blur={20}>
      <div className="grid xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col items-start gap-1 p-5">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-fg">
            {attention.toLocaleString('en-US')} {attention === 1 ? 'renewal needs' : 'renewals need'} action
          </h1>
          <p className="text-sm text-muted">Renewals and data health across all clients.</p>
          <div className="-ml-2 mt-3 flex flex-wrap gap-0.5">
            <Kpi label="expired" value={stats.critical} tone={stats.critical > 0 ? 'text-danger' : undefined} onClick={() => onOpenStats('critical')} />
            <Kpi label="expiring in 30 days" value={stats.expiring} tone={stats.expiring > 0 ? 'text-warn' : undefined} onClick={() => onOpenStats('expiring')} />
            <Kpi label="clients" value={stats.clients} onClick={() => onOpenStats('clients')} />
            <Kpi label="records" value={stats.total} onClick={() => onOpenStats('total')} />
            {canViewQuality && <Kpi label="data quality issues" value={qualityIssueCount} onClick={onOpenQuality} />}
          </div>
          {canViewHealth && (
            <button type="button" onClick={onOpenHealth} className="btn mt-3">
              <HeartPulse size={15} className="text-muted" />
              Health by client
            </button>
          )}
        </div>
        <ExpirationWindowsChart items={allItems} />
      </div>

      <div className="grid border-t border-line xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 divide-y divide-line">
          {canViewAlerts && (
            <section aria-labelledby="alerts-heading">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
                <div>
                  <h2 id="alerts-heading" className="text-[14px] font-semibold text-fg">Upcoming expirations</h2>
                  <p className="text-xs text-muted">{expiringItems.length} {expiringItems.length === 1 ? 'record' : 'records'} within {alertThreshold} days</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label="Days ahead" className="inline-flex rounded-control border border-line p-0.5">
                    {THRESHOLDS.map(days => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => onAlertThresholdChange(days)}
                        aria-pressed={alertThreshold === days}
                        aria-label={`Next ${days} days`}
                        className={`data rounded-control px-2 py-1.5 transition-colors ${alertThreshold === days ? 'bg-raised text-fg' : 'text-muted hover:text-fg'}`}
                      >
                        {days}d
                      </button>
                    ))}
                  </div>
                  <div role="group" aria-label="Status" className="inline-flex rounded-control border border-line p-0.5">
                    {STATUSES.map(status => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => onAlertStatusChange(status)}
                        aria-pressed={alertStatus === status}
                        className={`rounded-control px-2 py-1.5 text-xs transition-colors ${alertStatus === status ? 'bg-raised text-fg' : 'text-muted hover:text-fg'}`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {expiringItems.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <CheckCircle2 size={22} className="mx-auto mb-2 text-ok" />
                  <p className="text-sm text-fg">Nothing expires in this window.</p>
                  <p className="mt-1 text-xs text-muted">Widen the window or change the status filter.</p>
                </div>
              ) : (
                <ul className="border-t border-line divide-y divide-line">
                  {expiringItems.slice(0, ALERT_LIST_LIMIT).map(item => {
                    const status = getItemStatus(item.expiration_date, item.expiration_not_required)
                    const days = getDaysUntilExpiration(item.expiration_date)
                    const tracking = getProcessTracking(item)
                    const expired = status === 'Expired'
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onNavigateToItem(item)}
                          className="group flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-raised/50"
                        >
                          {expired
                            ? <XCircle size={15} className="flex-shrink-0 text-danger" aria-label="Expired" />
                            : <AlertTriangle size={15} className={`flex-shrink-0 ${status === 'Expiring' ? 'text-warn' : 'text-muted'}`} aria-label={status} />}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-fg">{item.name}</span>
                            <span className="block truncate text-xs text-muted">
                              {clientNames.get(item.client_id) ?? 'Unknown client'}, <CategoryTag category={item.category} />
                              {isProcessStale(item) && (
                                <span className="ml-2 font-medium text-warn">Renewal stalled {tracking?.ageDays ?? 0}d (limit {tracking?.limitDays ?? 5}d)</span>
                              )}
                            </span>
                          </span>
                          <span className="data hidden flex-shrink-0 text-muted sm:inline">{item.expiration_date}</span>
                          <span className={`min-w-[6.5rem] flex-shrink-0 whitespace-nowrap text-right text-sm font-medium ${expired ? 'text-danger' : status === 'Expiring' ? 'text-warn' : 'text-fg'}`}>
                            {expired ? `${Math.abs(days ?? 0)}d overdue` : days === 0 ? 'Today' : `${days}d left`}
                          </span>
                          <ChevronRight size={14} className="flex-shrink-0 text-muted/60 group-hover:text-fg" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}

              {expiringItems.length > ALERT_LIST_LIMIT && (
                <button
                  type="button"
                  onClick={() => onOpenStats('alerts')}
                  className="w-full border-t border-line py-2.5 text-sm font-medium text-accent transition-colors hover:bg-raised/50"
                >
                  View all {expiringItems.length} records
                </button>
              )}
            </section>
          )}
          <ClientAttentionChart clients={clients} onSelectClient={onSelectClient} />
        </div>
        <div className="border-t border-line xl:border-l xl:border-t-0">
          <CategoryBreakdownChart items={allItems} onSelectCategory={onSelectCategory} />
        </div>
      </div>
    </LiquidGlass>
  )
}
