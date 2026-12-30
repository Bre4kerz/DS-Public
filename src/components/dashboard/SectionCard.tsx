import { Fragment, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle, ArrowUpDown, ChevronRight, Copy as CopyIcon, XCircle,
  History, KeyRound, Lock, MoreHorizontal, Pencil, Plus, Trash2,
} from 'lucide-react'
import { type ClientVpn, type CmdbItem, type SectionData, hasCredentials } from '../../lib/supabase'
import ConnectButton from './ConnectButton'
import { getProcessTracking } from './processTracking'
import { DEFAULT_SECTION_COLUMNS, type SectionColumnKey } from './sectionColumns'
import ColumnVisibilityMenu from './ColumnVisibilityMenu'
import CopyableValue from './CopyableValue'
import SecureCredentialsPanel from './SecureCredentialsPanel'
import SensitiveCopyableValue from './SensitiveCopyableValue'
import StatusPill from './StatusPill'
import { categoryIcon, categoryLabel, sectionDomId } from './categoryIcons'
import NotSet from './NotSet'

// Inventory sections rarely carry a date, so the column starts hidden there.
const UNDATED_SECTIONS = ['Servers', 'NAS/Storage', 'Remote Access', 'OA Devices']

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

export default function SectionCard({ section, defaultOpen = false, canCreate = false, canEdit = false, canDelete = false, canViewCredentials = false, canEditCredentials = false, canViewHistory = false, highlightedItemId, onOpenChange, onAdd, onEdit, onDelete, onDuplicate, onHistory, onBulkReplaceCredentials, onBulkReplaceItems, onBulkDeleteItems, clientId, vpn, rdpUsername }: {
  section: SectionData
  defaultOpen?: boolean
  canCreate?: boolean
  canEdit?: boolean
  canDelete?: boolean
  canViewCredentials?: boolean
  canEditCredentials?: boolean
  canViewHistory?: boolean
  highlightedItemId?: string | null
  onOpenChange: (category: string, open: boolean) => void
  onAdd: (category: string) => void
  onEdit: (item: CmdbItem) => void
  onDelete: (id: string) => void
  onDuplicate: (item: CmdbItem) => void
  onHistory: (item: CmdbItem) => void
  onBulkReplaceCredentials: (category: string) => void
  onBulkReplaceItems: (category: string) => void
  onBulkDeleteItems: (category: string, items: CmdbItem[]) => void
  clientId: string
  /** The client's VPN; RDP and web consoles ask to connect to it first. */
  vpn: ClientVpn | null
  /** Domain user to prefill in downloaded .rdp files. */
  rdpUsername?: string
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set())
  const [sortBy, setSortBy] = useState<'name-asc' | 'name-desc' | 'type-asc' | 'type-desc'>('name-asc')
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false)
  const [actionsMenuPosition, setActionsMenuPosition] = useState({ top: 0, left: 0 })
  const actionsMenuButtonRef = useRef<HTMLButtonElement>(null)
  const actionsMenuRef = useRef<HTMLDivElement>(null)
  const Icon = categoryIcon(section.title)
  const isLicenseSection = section.title === 'Licenses'
  const isServiceSection = section.title === 'Services'
  const isWarrantySection = section.title === 'Warranty'
  const showsSerial = isServiceSection || isWarrantySection
  const tracksRenewal = isLicenseSection || isServiceSection || isWarrantySection
  // Bump a section's version when its default columns change; saved choices would override the new ones.
  const columnsVersion = isWarrantySection ? 'v4' : isServiceSection ? 'v3' : 'v2'
  const columnsStorageKey = `cmdb-section-columns:${columnsVersion}:${section.title}`
  const [visibleColumns, setVisibleColumns] = useState<Record<SectionColumnKey, boolean>>(() => {
    const categoryDefaults = {
      ...DEFAULT_SECTION_COLUMNS,
      expires: !UNDATED_SECTIONS.includes(section.title),
      status: tracksRenewal,
      ...(showsSerial && { secondaryDetail: false, identifier: false }),
      ...(isWarrantySection && { primaryDetail: false }),
    }
    try {
      const stored = localStorage.getItem(columnsStorageKey)
      return stored ? { ...categoryDefaults, ...JSON.parse(stored) } : categoryDefaults
    } catch {
      return categoryDefaults
    }
  })
  const expiredCount = section.rows.filter(r => r.status === 'Expired').length
  const expiringCount = section.rows.filter(r => r.status === 'Expiring').length
  const credentialCount = canViewCredentials ? section.rows.filter(r => hasCredentials(r.item)).length : 0
  const hasCreds = credentialCount > 0
  const serialLabel = isWarrantySection ? 'Serial number' : 'Serial / license'
  const columnOptions: Array<{ key: SectionColumnKey; label: string }> = [
    { key: 'type', label: 'Type' },
    ...(isWarrantySection ? [{ key: 'brand' as const, label: 'Brand' }] : []),
    { key: 'primaryDetail', label: isLicenseSection ? 'Vendor' : 'Domain / version' },
    { key: 'secondaryDetail', label: isLicenseSection ? 'Branch' : 'Role / usage' },
    { key: 'identifier', label: isLicenseSection ? 'Serial / license' : 'IP / ID' },
    ...(showsSerial ? [{ key: 'serial' as const, label: serialLabel }] : []),
    { key: 'expires', label: 'Expires' },
    { key: 'status', label: 'Status' },
    ...(tracksRenewal ? [{ key: 'process' as const, label: 'Renewal process' }] : []),
  ]
  const visibleColumnCount = 3 + columnOptions.filter(option => visibleColumns[option.key]).length

  const sortedRows = [...section.rows].sort((a, b) => {
    switch (sortBy) {
      case 'name-asc': return a.item.name.localeCompare(b.item.name)
      case 'name-desc': return b.item.name.localeCompare(a.item.name)
      case 'type-asc': return (a.item.item_type ?? '').localeCompare(b.item.item_type ?? '')
      case 'type-desc': return (b.item.item_type ?? '').localeCompare(a.item.item_type ?? '')
      default: return 0
    }
  })

  const toggleRow = (id: string) => {
    setExpandedRows(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSection = () => {
    setOpen(current => {
      const next = !current
      onOpenChange(section.title, next)
      return next
    })
  }

  useEffect(() => {
    if (highlightedItemId && section.rows.some(r => r.id === highlightedItemId)) {
      setOpen(true)
    }
  }, [highlightedItemId, section.rows])

  useEffect(() => {
    setOpen(defaultOpen)
  }, [defaultOpen])

  useEffect(() => {
    localStorage.setItem(columnsStorageKey, JSON.stringify(visibleColumns))
  }, [columnsStorageKey, visibleColumns])

  useEffect(() => {
    if (!actionsMenuOpen) return

    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!actionsMenuButtonRef.current?.contains(target) && !actionsMenuRef.current?.contains(target)) {
        setActionsMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActionsMenuOpen(false)
    }
    const closeMenu = () => setActionsMenuOpen(false)

    document.addEventListener('pointerdown', closeIfOutside)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', closeMenu)
    window.addEventListener('scroll', closeMenu, true)
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', closeMenu)
      window.removeEventListener('scroll', closeMenu, true)
    }
  }, [actionsMenuOpen])

  const toggleActionsMenu = () => {
    if (actionsMenuOpen) {
      setActionsMenuOpen(false)
      return
    }
    const rect = actionsMenuButtonRef.current?.getBoundingClientRect()
    if (rect) {
      const actionCount = Number(canEdit) + Number(canEdit && canEditCredentials && hasCreds) + Number(canDelete)
      const estimatedMenuHeight = actionCount * 52 + 10
      const opensUpward = window.innerHeight - rect.bottom < estimatedMenuHeight + 16
      setActionsMenuPosition({
        top: opensUpward ? Math.max(8, rect.top - estimatedMenuHeight - 6) : rect.bottom + 6,
        left: Math.max(12, rect.right - 232),
      })
    }
    setActionsMenuOpen(true)
  }

  const headerCell = 'px-3 py-2 text-left text-xs font-medium text-muted'

  return (
    <section id={sectionDomId(section.title)} className="scroll-mt-20 border-t border-line">
      <div className="flex items-center gap-2 px-4 py-2.5 md:px-5">
        <button
          type="button"
          onClick={toggleSection}
          aria-expanded={open}
          className="-ml-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-control px-1.5 py-0.5 text-left"
        >
          <Icon size={17} className="flex-shrink-0 text-muted" aria-hidden="true" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-[15px] font-semibold text-fg">{categoryLabel(section.title)}</span>
              <ChevronRight size={15} className={`flex-shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-90' : ''}`} />
            </span>
            <span className="block text-xs text-muted">
              {plural(section.rows.length, 'record')}
              {hasCreds && <span className="hidden sm:inline">, {credentialCount} with credentials</span>}
            </span>
          </span>
          {expiredCount > 0 && (
            <span className="ml-1 inline-flex flex-shrink-0 items-center gap-1 text-xs font-medium text-danger">
              <XCircle size={12} aria-hidden="true" />
              {expiredCount}<span className="hidden sm:inline"> expired</span>
            </span>
          )}
          {expiringCount > 0 && (
            <span className="ml-1 inline-flex flex-shrink-0 items-center gap-1 text-xs font-medium text-warn">
              <AlertTriangle size={12} aria-hidden="true" />
              {expiringCount}<span className="hidden sm:inline"> expiring</span>
            </span>
          )}
        </button>

        <div className="flex flex-shrink-0 items-center gap-1">
          {canCreate && (
            <button
              type="button"
              onClick={() => onAdd(section.title)}
              className="btn h-7 px-2 text-xs"
              title={`Add record to ${section.title}`}
            >
              <Plus size={14} />
              <span className="hidden sm:inline">Add</span>
            </button>
          )}
          {(canEdit || canDelete) && (
            <button
              ref={actionsMenuButtonRef}
              type="button"
              onClick={toggleActionsMenu}
              className="btn-icon h-7 w-7"
              aria-label={`More actions for ${section.title}`}
              aria-haspopup="menu"
              aria-expanded={actionsMenuOpen}
              title="More actions"
            >
              <MoreHorizontal size={16} />
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="pb-4">
          <div className="flex items-center justify-end gap-2 px-4 pb-2.5 md:px-5">
            <ColumnVisibilityMenu
              options={columnOptions}
              visible={visibleColumns}
              onToggle={key => setVisibleColumns(previous => ({ ...previous, [key]: !previous[key] }))}
            />
            <label className="sr-only" htmlFor={`sort-${section.title}`}>Sort {section.title}</label>
            <select
              id={`sort-${section.title}`}
              value={sortBy}
              onChange={e => setSortBy(e.target.value as typeof sortBy)}
              className="field h-7 w-auto cursor-pointer bg-surface px-2 text-xs"
            >
              <option value="name-asc">Name A-Z</option>
              <option value="name-desc">Name Z-A</option>
              <option value="type-asc">Type A-Z</option>
              <option value="type-desc">Type Z-A</option>
            </select>
          </div>

          <div className="mx-4 overflow-x-auto md:mx-5">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line">
                  <th className="w-9 py-2 pl-3" aria-label="Credentials"></th>
                  {visibleColumns.type && <th className={`hidden sm:table-cell ${headerCell}`}>Type</th>}
                  <th className={headerCell}>Name</th>
                  {isWarrantySection && visibleColumns.brand && <th className={`${headerCell} hidden sm:table-cell`}>Brand</th>}
                  {visibleColumns.primaryDetail && <th className={`${headerCell} hidden md:table-cell`}>{isLicenseSection ? 'Vendor' : 'Domain / version'}</th>}
                  {visibleColumns.secondaryDetail && <th className={`${headerCell} hidden lg:table-cell`}>{isLicenseSection ? 'Branch' : 'Role / usage'}</th>}
                  {visibleColumns.identifier && <th className={`${headerCell} hidden sm:table-cell`}>{isLicenseSection ? 'Serial / license' : 'IP / ID'}</th>}
                  {showsSerial && visibleColumns.serial && <th className={`${headerCell} hidden sm:table-cell`}>{serialLabel}</th>}
                  {visibleColumns.expires && <th className={`${headerCell} whitespace-nowrap`}>Expires</th>}
                  {visibleColumns.status && <th className={`${headerCell} w-32 whitespace-nowrap`}>Status</th>}
                  {tracksRenewal && visibleColumns.process && <th className={`${headerCell} hidden lg:table-cell`}>Renewal process</th>}
                  <th className={`${headerCell} w-32 pr-3 text-right`}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sortedRows.map(row => {
                  const isExpanded = expandedRows.has(row.id)
                  const creds = canViewCredentials && hasCredentials(row.item)
                  const isHighlighted = highlightedItemId === row.id
                  const processTracking = tracksRenewal ? getProcessTracking(row.item) : null

                  return (
                    <Fragment key={row.id}>
                      <tr
                        id={'item-' + row.id}
                        onClick={() => {
                          // Mouse shortcut; the chevron button is the keyboard control.
                          if (creds) toggleRow(row.id)
                        }}
                        className={`group transition-colors hover:bg-raised/50 ${isHighlighted ? 'row-highlight' : ''} ${creds ? 'cursor-pointer' : ''}`}
                      >
                        <td className="py-2.5 pl-3 align-top">
                          {creds ? (
                            <button
                              type="button"
                              onClick={event => {
                                event.stopPropagation()
                                toggleRow(row.id)
                              }}
                              className="btn-icon h-6 w-6"
                              aria-expanded={isExpanded}
                              aria-controls={`credentials-${row.id}`}
                              aria-label={isExpanded ? `Hide credentials for ${row.name}` : `Show credentials for ${row.name}`}
                              title="Credentials"
                            >
                              <ChevronRight size={14} className={`transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`} />
                            </button>
                          ) : (
                            <span className="inline-block w-6" />
                          )}
                        </td>

                        {visibleColumns.type && <td className="hidden px-3 py-2.5 align-top text-muted sm:table-cell">
                          {row.type || <NotSet />}
                        </td>}

                        <td className="px-3 py-2.5 align-top">
                          <p className="font-medium text-fg">{row.name || <NotSet />}</p>
                          {visibleColumns.identifier && !isLicenseSection && row.ip && (
                            <p className="data mt-0.5 text-muted sm:hidden">{row.ip}</p>
                          )}
                          {isWarrantySection && (
                            <p className="mt-0.5 text-xs text-muted sm:hidden">
                              {visibleColumns.brand && row.item.branch}{' '}
                              {visibleColumns.serial && <span className="data text-fg">{row.item.serial}</span>}
                            </p>
                          )}
                          {row.item.notes && (
                            <p className="mt-0.5 max-w-[260px] truncate text-xs text-muted" title={row.item.notes}>{row.item.notes}</p>
                          )}
                          {isLicenseSection && (
                            <p className="mt-0.5 text-xs text-muted">Qty <span className="data text-fg">{row.item.qty ?? 1}</span></p>
                          )}
                          {tracksRenewal && row.item.process && (
                            <p className={`mt-0.5 max-w-[240px] truncate text-xs lg:hidden ${processTracking?.stalled ? 'text-warn' : 'text-muted'}`}>
                              {row.item.process}
                              {processTracking?.ageDays !== null && processTracking?.ageDays !== undefined
                                ? `, ${processTracking.ageDays}d`
                                : ''}
                            </p>
                          )}
                        </td>

                        {isWarrantySection && visibleColumns.brand && <td className="hidden whitespace-nowrap px-3 py-2.5 align-top text-fg sm:table-cell">
                          {row.item.branch || <NotSet />}
                        </td>}

                        {visibleColumns.primaryDetail && <td className="hidden px-3 py-2.5 align-top md:table-cell">
                          {isLicenseSection
                            ? <span className="text-fg">{row.item.vendor || <NotSet />}</span>
                            : <span className="data text-fg">{row.domain || <NotSet />}</span>}
                        </td>}

                        {visibleColumns.secondaryDetail && <td className="hidden px-3 py-2.5 align-top text-muted lg:table-cell">
                          {(isLicenseSection ? row.item.branch : row.role) || <NotSet />}
                        </td>}

                        {visibleColumns.identifier && <td className="hidden px-3 py-2 align-top sm:table-cell">
                          {isLicenseSection ? (
                            <SensitiveCopyableValue value={row.item.serial ?? ''} label="serial or license" />
                          ) : (
                            <CopyableValue value={row.ip} label="IP" />
                          )}
                        </td>}

                        {showsSerial && visibleColumns.serial && <td className="hidden px-3 py-2 align-top sm:table-cell">
                          {/* A service tag is printed on the equipment; it isn't a secret like a license key. */}
                          {isWarrantySection
                            ? <CopyableValue value={row.item.serial ?? ''} label="serial number" />
                            : <SensitiveCopyableValue value={row.item.serial ?? ''} label="serial or license" />}
                        </td>}

                        {visibleColumns.expires && <td className="whitespace-nowrap px-3 py-2.5 align-top">
                          {row.item.expiration_date && !row.item.expiration_not_required ? (
                            <span className={`data ${row.status === 'Expired' ? 'text-danger' : row.status === 'Expiring' ? 'text-warn' : 'text-fg'}`}>
                              {row.item.expiration_date}
                            </span>
                          ) : <NotSet />}
                        </td>}

                        {visibleColumns.status && <td className="px-3 py-2.5 align-top">
                          <StatusPill status={row.status} />
                        </td>}

                        {tracksRenewal && visibleColumns.process && (
                          <td className="hidden max-w-[240px] px-3 py-2.5 align-top lg:table-cell">
                            {row.item.process ? (
                              <div title={row.item.process}>
                                <p className="truncate font-medium text-fg">{row.item.process}</p>
                                <p className={`mt-0.5 text-xs ${processTracking?.stalled ? 'font-medium text-warn' : 'text-muted'}`}>
                                  {processTracking?.ageDays === null
                                    ? 'Tracking not started'
                                    : processTracking?.stalled
                                      ? `Stalled for ${processTracking?.ageDays}d (limit ${processTracking?.limitDays}d)`
                                      : `${processTracking?.ageDays ?? 0}d in stage, limit ${processTracking?.limitDays ?? 5}d`}
                                </p>
                              </div>
                            ) : (
                              <NotSet />
                            )}
                          </td>
                        )}

                        <td className="py-1.5 pr-2 align-top">
                          <div className="flex items-center justify-end gap-1" onClick={event => event.stopPropagation()}>
                          <ConnectButton item={row.item} clientId={clientId} vpn={vpn} rdpUsername={rdpUsername} />
                          <div
                            className="flex items-center justify-end gap-0.5 transition-opacity focus-within:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                            onClick={event => event.stopPropagation()}
                          >
                            {canViewHistory && (
                              <button type="button" onClick={() => onHistory(row.item)} className="btn-icon h-7 w-7" title="History" aria-label={`History of ${row.name}`}>
                                <History size={14} />
                              </button>
                            )}
                            {canEdit && (
                              <>
                                <button type="button" onClick={() => onDuplicate(row.item)} className="btn-icon h-7 w-7" title="Duplicate" aria-label={`Duplicate ${row.name}`}>
                                  <CopyIcon size={14} />
                                </button>
                                <button type="button" onClick={() => onEdit(row.item)} className="btn-icon h-7 w-7" title="Edit" aria-label={`Edit ${row.name}`}>
                                  <Pencil size={14} />
                                </button>
                              </>
                            )}
                            {canDelete && (
                              <button type="button" onClick={() => onDelete(row.id)} className="btn-icon h-7 w-7 hover:text-danger" title="Delete" aria-label={`Delete ${row.name}`}>
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && creds && (
                        <tr id={`credentials-${row.id}`} className="bg-bg/60">
                          <td colSpan={visibleColumnCount} className="px-4 py-3">
                            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
                              <Lock size={12} aria-hidden="true" />
                              Credentials
                            </p>
                            <SecureCredentialsPanel itemId={row.item.id} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            {sortedRows.length === 0 && (
              <p className="py-8 text-center text-sm text-muted">No records in this category yet.</p>
            )}
          </div>
        </div>
      )}

      {actionsMenuOpen && createPortal(
        <div
          ref={actionsMenuRef}
          aria-label={`Actions for ${section.title}`}
          className="menu menu-enter fixed z-[70] w-56"
          style={{ top: actionsMenuPosition.top, left: actionsMenuPosition.left }}
        >
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setActionsMenuOpen(false)
                onBulkReplaceItems(section.title)
              }}
              className="menu-item items-start"
            >
              <ArrowUpDown size={14} className="mt-0.5 text-muted" />
              <span>
                <span className="block">Bulk edit records</span>
                <span className="block text-xs text-muted">Replace matching field values</span>
              </span>
            </button>
          )}
          {canEdit && canEditCredentials && hasCreds && (
            <button
              type="button"
              onClick={() => {
                setActionsMenuOpen(false)
                onBulkReplaceCredentials(section.title)
              }}
              className="menu-item items-start"
            >
              <KeyRound size={14} className="mt-0.5 text-muted" />
              <span>
                <span className="block">Replace credentials</span>
                <span className="block text-xs text-muted">Update matching values in bulk</span>
              </span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setActionsMenuOpen(false)
                onBulkDeleteItems(section.title, section.rows.map(row => row.item))
              }}
              className="menu-item items-start text-danger"
            >
              <Trash2 size={14} className="mt-0.5" />
              <span>
                <span className="block">Delete multiple records</span>
                <span className="block text-xs text-muted">Select records to remove</span>
              </span>
            </button>
          )}
        </div>,
        document.body,
      )}
    </section>
  )
}
