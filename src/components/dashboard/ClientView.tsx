import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ChevronsDownUp, ChevronsUpDown, Pencil, Plus, Server, Trash2 } from 'lucide-react'
import { type ClientVpn, type CmdbItem, getClientDomainCredentials, getClientVpn } from '../../lib/supabase'
import ClientVpnCard from './ClientVpnCard'
import type { ClientWithItems } from '../../hooks/useCmdbData'
import ClientDomainCard from './ClientDomainCard'
import SectionCard from './SectionCard'
import { categoryIcon, categoryLabel, sectionDomId } from './categoryIcons'
import StatusPill from './StatusPill'
import LiquidGlass from '../glass/LiquidGlass'
import StarButton from '../ui/StarButton'
import { clientLogoUrl } from '../../lib/clientLogo'

type Permissions = {
  create: boolean
  edit: boolean
  delete: boolean
  viewCredentials: boolean
  editCredentials: boolean
  viewHistory: boolean
}

function Metric({ label, value, tone = 'text-fg' }: { label: string; value: number; tone?: string }) {
  return (
    <span className="text-sm text-muted"><span className={`font-semibold ${tone}`}>{value}</span> {label}</span>
  )
}

const initialsOf = (name: string) => name
  .replace(/\(.*?\)/g, '')
  .split(/\s+/)
  .filter(word => /^[A-Za-zÀ-ÿ0-9]/.test(word))
  .slice(0, 2)
  .map(word => word[0].toUpperCase())
  .join('') || '?'

export default function ClientView({
  client,
  openSections,
  onSectionOpenChange,
  onToggleAllSections,
  allSectionsOpen,
  highlightedItemId,
  can,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onDuplicateItem,
  onItemHistory,
  onBulkReplaceCredentials,
  onBulkReplaceItems,
  onBulkDeleteItems,
  onEditClient,
  onDeleteClient,
}: {
  client: ClientWithItems
  openSections: Set<string>
  onSectionOpenChange: (category: string, open: boolean) => void
  onToggleAllSections: () => void
  allSectionsOpen: boolean
  highlightedItemId: string | null
  can: Permissions
  onAddItem: (category: string) => void
  onEditItem: (item: CmdbItem) => void
  onDeleteItem: (id: string) => void
  onDuplicateItem: (item: CmdbItem) => void
  onItemHistory: (item: CmdbItem) => void
  onBulkReplaceCredentials: (category: string) => void
  onBulkReplaceItems: (category: string) => void
  onBulkDeleteItems: (category: string, items: CmdbItem[]) => void
  onEditClient: () => void
  onDeleteClient: () => void
}) {
  const { summary } = client
  const [vpn, setVpn] = useState<ClientVpn | null>(null)
  const [vpnLoading, setVpnLoading] = useState(false)
  const [vpnError, setVpnError] = useState('')
  const [domainUser, setDomainUser] = useState<string | undefined>(undefined)

  // VPN and domain user feed the Connect buttons; both need credential access.
  const loadAccess = useCallback(async () => {
    if (!can.viewCredentials) {
      setVpn(null)
      setDomainUser(undefined)
      return
    }
    setVpnLoading(true)
    setVpnError('')
    const [vpnResult, domainResult] = await Promise.allSettled([getClientVpn(client.id), getClientDomainCredentials(client.id)])
    if (vpnResult.status === 'fulfilled') setVpn(vpnResult.value)
    else {
      setVpn(null)
      setVpnError(vpnResult.reason instanceof Error ? vpnResult.reason.message : 'Unknown error')
    }
    if (domainResult.status === 'fulfilled' && domainResult.value?.username) {
      // Used exactly as stored: "CORP\user" or "user@corp.com" sign in to the domain,
      // a bare "Administrator" or ".\Administrator" stays a local account.
      setDomainUser(domainResult.value.username.trim())
    } else {
      setDomainUser(undefined)
    }
    setVpnLoading(false)
  }, [client.id, can.viewCredentials])

  useEffect(() => { void loadAccess() }, [loadAccess])
  const logo = clientLogoUrl(client.logo_path)
  const overallStatus = summary.critical > 0 ? 'Expired' : summary.expiring > 0 ? 'Expiring' : 'OK'

  let actions: ReactNode = null
  if (can.edit || can.delete) {
    actions = (
      <>
        {can.edit && (
          <button type="button" onClick={onEditClient} className="btn-icon" title="Rename client" aria-label={`Rename ${client.name}`}>
            <Pencil size={15} />
          </button>
        )}
        {can.delete && (
          <button type="button" onClick={onDeleteClient} className="btn-icon hover:text-danger" title="Delete client" aria-label={`Delete ${client.name}`}>
            <Trash2 size={15} />
          </button>
        )}
      </>
    )
  }

  const openSection = (category: string) => {
    onSectionOpenChange(category, true)
    setTimeout(() => {
      document.getElementById(sectionDomId(category))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  return (
    <LiquidGlass refract={false} blur={20}>
      <header>
        <div className="space-y-4 p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              {logo ? (
                <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-panel bg-white p-2 ring-1 ring-inset ring-black/5" aria-hidden="true">
                  <img src={logo} alt="" className="h-full w-full object-contain" draggable={false} />
                </span>
              ) : (
                <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-panel bg-raised text-base font-semibold text-fg" aria-hidden="true">
                  {initialsOf(client.name)}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="min-w-0 break-words text-[28px] font-semibold leading-tight tracking-tight text-fg">{client.name}</h1>
                  {client.sections.length > 0 && <StatusPill status={overallStatus} />}
                  <span className="flex items-center">{actions}</span>
                </div>
                <p className="mt-0.5 text-sm text-muted">
                  {client.sections.length} {client.sections.length === 1 ? 'category' : 'categories'}, {summary.services} {summary.services === 1 ? 'record' : 'records'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {client.sections.length > 0 && (
                <button type="button" onClick={onToggleAllSections} className="btn">
                  {allSectionsOpen ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
                  {allSectionsOpen ? 'Collapse all' : 'Expand all'}
                </button>
              )}
              {can.create && (
                <StarButton onClick={() => onAddItem('')}>
                  <Plus size={14} />
                  Add record
                </StarButton>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <Metric label={summary.services === 1 ? 'record' : 'records'} value={summary.services} />
            <Metric label={summary.licenses === 1 ? 'license' : 'licenses'} value={summary.licenses} />
            <Metric label="expiring in 30 days" value={summary.expiring} tone={summary.expiring > 0 ? 'text-warn' : undefined} />
            <Metric label="expired" value={summary.critical} tone={summary.critical > 0 ? 'text-danger' : undefined} />
          </div>

          {client.sections.length > 0 && (
            <nav aria-label="Jump to category" className="-mx-2 flex flex-wrap gap-0.5">
              {client.sections.map(section => {
                const Icon = categoryIcon(section.title)
                return (
                  <button
                    key={section.title}
                    type="button"
                    onClick={() => openSection(section.title)}
                    className="btn btn-ghost h-7 px-2 text-xs"
                  >
                    <Icon size={13} aria-hidden="true" />
                    {categoryLabel(section.title)}
                    <span className="data text-muted">{section.rows.length}</span>
                  </button>
                )
              })}
            </nav>
          )}

          {can.viewCredentials && (
            <ClientDomainCard
              key={client.id}
              clientId={client.id}
              clientName={client.name}
              canEdit={can.editCredentials}
            />
          )}

          {can.viewCredentials && (
            <ClientVpnCard
              clientId={client.id}
              clientName={client.name}
              vpn={vpn}
              loading={vpnLoading}
              error={vpnError}
              canEdit={can.editCredentials}
              onSaved={() => void loadAccess()}
              onRetry={() => void loadAccess()}
              rdpUsername={domainUser}
            />
          )}
        </div>
      </header>

      <div>
        {client.sections.map(section => (
          <SectionCard
            key={client.id + '-' + section.title}
            section={section}
            defaultOpen={openSections.has(section.title)}
            canCreate={can.create}
            canEdit={can.edit}
            canDelete={can.delete}
            canViewCredentials={can.viewCredentials}
            canEditCredentials={can.editCredentials}
            canViewHistory={can.viewHistory}
            highlightedItemId={highlightedItemId}
            onOpenChange={onSectionOpenChange}
            onAdd={onAddItem}
            onEdit={onEditItem}
            onDelete={onDeleteItem}
            onDuplicate={onDuplicateItem}
            onHistory={onItemHistory}
            onBulkReplaceCredentials={onBulkReplaceCredentials}
            onBulkReplaceItems={onBulkReplaceItems}
            onBulkDeleteItems={onBulkDeleteItems}
            clientId={client.id}
            vpn={vpn}
            rdpUsername={domainUser}
          />
        ))}
        {client.sections.length === 0 && (
          <div className="border-t border-line px-4 py-14 text-center">
            <Server size={24} className="mx-auto mb-2 text-muted" />
            <p className="text-sm text-fg">This client has no records yet.</p>
            {can.create && (
              <button type="button" onClick={() => onAddItem('')} className="btn btn-primary mt-3">
                <Plus size={14} />
                Add the first record
              </button>
            )}
          </div>
        )}
      </div>
    </LiquidGlass>
  )
}
