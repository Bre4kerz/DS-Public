import { useMemo } from 'react'
import { CheckCircle2, HeartPulse } from 'lucide-react'
import { type CmdbItem, getDaysUntilExpiration } from '../../lib/supabase'
import type { ClientWithItems } from '../../hooks/useCmdbData'
import Modal from './Modal'

type QualitySeverity = 'critical' | 'error' | 'warning'
type QualityIssueLike = {
  item_id: string | null
  severity: QualitySeverity
}

function Count({ value, tone }: { value: number; tone: string }) {
  return <span className={`data ${value > 0 ? tone : 'text-muted'}`}>{value}</span>
}

export default function HealthOverviewModal({
  allItems,
  clients,
  qualityIssues,
  onClose,
  onSelectClient,
}: {
  allItems: CmdbItem[]
  clients: ClientWithItems[]
  qualityIssues: QualityIssueLike[]
  onClose: () => void
  onSelectClient: (clientId: string) => void
}) {
  const { windows, qualityBySeverity, clientRows } = useMemo(() => {
    const days = allItems
      .filter(item => !item.expiration_not_required)
      .map(item => getDaysUntilExpiration(item.expiration_date))
      .filter((value): value is number => value !== null)
    const between = (min: number, max: number) => days.filter(value => value >= min && value <= max).length

    const clientByItem = new Map(allItems.map(item => [item.id, item.client_id]))
    const qualityByClient = new Map<string, number>()
    const bySeverity: Record<QualitySeverity, number> = { critical: 0, error: 0, warning: 0 }
    for (const issue of qualityIssues) {
      bySeverity[issue.severity] = (bySeverity[issue.severity] ?? 0) + 1
      const clientId = issue.item_id ? clientByItem.get(issue.item_id) : undefined
      if (clientId) qualityByClient.set(clientId, (qualityByClient.get(clientId) ?? 0) + 1)
    }

    const rows = clients
      .map(client => ({
        client,
        expiring: client.summary.expiring,
        expired: client.summary.critical,
        qualityIssues: qualityByClient.get(client.id) ?? 0,
      }))
      .filter(row => row.expiring > 0 || row.expired > 0 || row.qualityIssues > 0)
      .sort((a, b) => (b.expired * 2 + b.expiring + b.qualityIssues) - (a.expired * 2 + a.expiring + a.qualityIssues))

    return {
      windows: [
        { label: 'Expired', value: days.filter(value => value < 0).length, tone: 'text-danger' },
        { label: '0-30 days', value: between(0, 30), tone: 'text-warn' },
        { label: '31-60 days', value: between(31, 60), tone: 'text-fg' },
        { label: '61-90 days', value: between(61, 90), tone: 'text-fg' },
      ],
      qualityBySeverity: bySeverity,
      clientRows: rows,
    }
  }, [allItems, clients, qualityIssues])

  return (
    <Modal
      title="Health by client"
      subtitle="Expirations and open data quality issues per client."
      icon={<HeartPulse size={16} />}
      size="lg"
      onClose={onClose}
      bodyClassName="p-0"
    >
      <div className="grid border-b border-line sm:grid-cols-2 sm:divide-x sm:divide-line">
        <div className="px-5 py-3">
          <p className="mb-1.5 text-xs font-medium text-muted">Expirations</p>
          <dl className="flex flex-wrap gap-x-5 gap-y-1">
            {windows.map(window => (
              <div key={window.label} className="flex flex-row-reverse items-baseline justify-end gap-1.5">
                <dt className="text-xs text-muted">{window.label}</dt>
                <dd className={`text-[15px] font-semibold ${window.value > 0 ? window.tone : 'text-muted'}`}>{window.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="px-5 py-3">
          <p className="mb-1.5 text-xs font-medium text-muted">Open data quality issues</p>
          <dl className="flex flex-wrap gap-x-5 gap-y-1">
            {([
              ['critical', 'Critical'],
              ['error', 'Error'],
              ['warning', 'Warning'],
            ] as const).map(([key, label]) => (
              <div key={key} className="flex flex-row-reverse items-baseline justify-end gap-1.5">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className={`text-[15px] font-semibold ${qualityBySeverity[key] > 0 ? 'text-fg' : 'text-muted'}`}>{qualityBySeverity[key]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {clientRows.length === 0 ? (
        <div className="py-12 text-center">
          <CheckCircle2 size={24} className="mx-auto mb-2 text-ok" />
          <p className="text-sm text-fg">No client needs attention right now.</p>
        </div>
      ) : (
        <table className="w-full text-[13px]">
          <caption className="sr-only">Clients that need attention</caption>
          <thead className="sticky top-0 bg-surface/90 text-xs text-muted backdrop-blur">
            <tr className="border-b border-line">
              <th className="px-5 py-2 text-left font-medium">Client</th>
              <th className="w-20 px-3 py-2 text-right font-medium">Expired</th>
              <th className="w-20 px-3 py-2 text-right font-medium">Expiring</th>
              <th className="w-24 px-5 py-2 text-right font-medium">Data issues</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {clientRows.map(row => (
              <tr
                key={row.client.id}
                onClick={() => { onSelectClient(row.client.id); onClose() }}
                className="cursor-pointer transition-colors hover:bg-raised/50"
              >
                <td className="max-w-0 px-5 py-2">
                  <button
                    type="button"
                    onClick={event => { event.stopPropagation(); onSelectClient(row.client.id); onClose() }}
                    className="block w-full truncate text-left font-medium text-fg hover:underline"
                    title={row.client.name}
                  >
                    {row.client.name}
                  </button>
                </td>
                <td className="px-3 py-2 text-right"><Count value={row.expired} tone="text-danger" /></td>
                <td className="px-3 py-2 text-right"><Count value={row.expiring} tone="text-warn" /></td>
                <td className="px-5 py-2 text-right"><Count value={row.qualityIssues} tone="text-fg" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  )
}
