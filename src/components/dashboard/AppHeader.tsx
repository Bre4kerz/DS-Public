import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Building2, ChevronDown, LogOut, Menu, PanelLeft, Plus, RefreshCw, Search, Ticket, X,
} from 'lucide-react'
import type { CmdbItem } from '../../lib/supabase'
import type { ClientWithItems } from '../../hooks/useCmdbData'
import ThemeToggle from './ThemeToggle'
import BoringButton from './BoringButton'
import CategoryTag from './CategoryTag'
import AnimatedList from '../ui/AnimatedList'
import StarButton from '../ui/StarButton'

export type HeaderMenuAction = {
  key: string
  label: string
  icon: ReactNode
  onSelect: () => void
}

type SearchResult = { item: CmdbItem; client?: ClientWithItems }

export default function AppHeader({
  logoSrc,
  userId,
  userEmail,
  search,
  onSearchChange,
  clientResults,
  itemResults,
  onSelectClient,
  onSelectItem,
  canCreate,
  onNewRecord,
  onRefresh,
  refreshing,
  menuActions,
  onSignOut,
  onOpenRail,
}: {
  logoSrc: string
  userId?: string
  userEmail?: string
  search: string
  onSearchChange: (value: string) => void
  clientResults: ClientWithItems[]
  itemResults: SearchResult[]
  onSelectClient: (clientId: string) => void
  onSelectItem: (item: CmdbItem) => void
  canCreate: boolean
  onNewRecord: () => void
  onRefresh: () => void
  refreshing: boolean
  menuActions: HeaderMenuAction[]
  onSignOut: () => void
  onOpenRail: () => void
}) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const shownClients = clientResults.slice(0, 5)
  const options: Array<{ kind: 'client'; client: ClientWithItems } | { kind: 'item'; result: SearchResult }> = [
    ...shownClients.map(client => ({ kind: 'client' as const, client })),
    ...itemResults.map(result => ({ kind: 'item' as const, result })),
  ]
  const showResults = searchOpen && search.trim().length > 0

  useEffect(() => setActiveIndex(0), [search])

  // "S" or "/" focuses search from anywhere, except while typing in a field, with a
  // modifier held (Ctrl+S and similar keep their meaning) or behind an open dialog.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key !== '/' && event.key.toLowerCase() !== 's') return
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
      if (target.closest('input, textarea, select, [contenteditable]')) return
      if (document.querySelector('[aria-modal="true"]')) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!searchOpen && !menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!searchRef.current?.contains(target)) setSearchOpen(false)
      if (!menuRef.current?.contains(target)) setMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [searchOpen, menuOpen])

  const choose = (index: number) => {
    const option = options[index]
    if (!option) return
    if (option.kind === 'client') {
      onSelectClient(option.client.id)
      onSearchChange('')
    } else {
      onSelectItem(option.result.item)
    }
    setSearchOpen(false)
    inputRef.current?.blur()
  }

  return (
    <header className="glass-bar sticky top-0 z-30 border-b border-line/60">
      <div className="flex min-h-14 flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-3 px-3 py-2.5 sm:flex-nowrap sm:py-0 md:px-5">
        <button type="button" onClick={onOpenRail} className="btn-icon lg:hidden" aria-label="Show clients">
          <PanelLeft size={18} />
        </button>
        <img src={logoSrc} alt="DS" className="app-logo h-5 w-auto flex-shrink-0 object-contain sm:h-6 md:h-7" />
        <span className="hidden text-sm text-muted xl:inline">Services dashboard</span>

        <div ref={searchRef} className="relative order-last w-full basis-full sm:order-none sm:mx-auto sm:max-w-xl sm:basis-auto">
          <div className="field-box bg-surface/40">
            <Search size={15} className="flex-shrink-0 text-muted" aria-hidden="true" />
            <input
              ref={inputRef}
              value={search}
              onChange={event => { onSearchChange(event.target.value); setSearchOpen(true) }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={event => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setActiveIndex(index => Math.min(index + 1, options.length - 1))
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setActiveIndex(index => Math.max(index - 1, 0))
                } else if (event.key === 'Enter') {
                  event.preventDefault()
                  choose(activeIndex)
                } else if (event.key === 'Escape') {
                  onSearchChange('')
                  setSearchOpen(false)
                }
              }}
              placeholder="Search clients, records, IPs, serials"
              className="w-full bg-transparent text-sm text-fg outline-none"
              role="combobox"
              aria-expanded={showResults}
              aria-controls="global-search-results"
              aria-activedescendant={showResults && options[activeIndex] ? `search-option-${activeIndex}` : undefined}
              aria-label="Search clients and records"
            />
            {search ? (
              <button type="button" onClick={() => { onSearchChange(''); inputRef.current?.focus() }} className="-mr-1.5 rounded-control p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label="Clear search">
                <X size={14} />
              </button>
            ) : (
              <kbd className="hidden rounded-control border border-line px-1.5 font-mono text-[11px] text-muted sm:inline" aria-label="Press S to search">S</kbd>
            )}
          </div>

          {showResults && (options.length === 0 ? (
            <div id="global-search-results" role="listbox" className="menu menu-enter absolute left-0 right-0 top-full mt-1">
              <p className="px-3 py-4 text-center text-sm text-muted">No clients or records match “{search.trim()}”.</p>
            </div>
          ) : (
            // The glass lives on this wrapper: a mask on the same element would cancel its backdrop blur.
            <div className="menu menu-enter absolute left-0 right-0 top-full mt-1">
            <AnimatedList
              items={options}
              getKey={option => (option.kind === 'client' ? `c-${option.client.id}` : `i-${option.result.item.id}`)}
              selectedIndex={activeIndex}
              onHoverIndex={setActiveIndex}
              onChoose={(_, index) => choose(index)}
              optionId={index => `search-option-${index}`}
              stagger={0.025}
              listProps={{ id: 'global-search-results', role: 'listbox', 'aria-label': 'Search results' }}
              className="relative max-h-[70dvh] overflow-y-auto"
              itemClassName="rounded-control"
              renderBefore={(option, index) => (
                index === 0 && option.kind === 'client'
                  ? <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-muted">Clients</p>
                  : option.kind === 'item' && index === shownClients.length
                    ? <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-muted">Records</p>
                    : null
              )}
              renderItem={option => (
                <span className="flex w-full items-center gap-3 px-2.5 py-2 text-left">
                  {option.kind === 'client' ? (
                    <>
                      <Building2 size={15} className="flex-shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate text-sm text-fg">{option.client.name}</span>
                      <span className="data flex-shrink-0 text-muted">{option.client.items.length}</span>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-fg">{option.result.item.name}</span>
                        <span className="block truncate text-xs text-muted">{option.result.client?.name ?? 'Unknown client'}, <CategoryTag category={option.result.item.category} /></span>
                      </span>
                      {option.result.item.ip && <span className="data flex-shrink-0 text-muted">{option.result.item.ip}</span>}
                    </>
                  )}
                </span>
              )}
            />
            </div>
          ))}
        </div>

        <div className="ml-auto flex flex-shrink-0 items-center gap-1 sm:ml-0">
          {canCreate && (
            <StarButton onClick={onNewRecord} title="New record">
              <Plus size={15} />
              <span className="hidden md:inline">New record</span>
            </StarButton>
          )}
          <a href={import.meta.env.VITE_TIK_URL || 'https://tik.example.com'} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" title="Open Tik">
            <Ticket size={15} />
            <span className="hidden md:inline">Tik</span>
          </a>
          <button type="button" onClick={onRefresh} className="btn-icon" title="Refresh data" aria-label="Refresh data">
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
          {userId && <ThemeToggle userId={userId} />}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen(open => !open)}
              className="btn btn-ghost px-2"
              aria-expanded={menuOpen}
              aria-label="Account and tools"
            >
              <Menu size={16} />
              <ChevronDown size={13} className="hidden sm:block" />
            </button>
            {menuOpen && (
              <div className="menu menu-enter absolute right-0 top-full z-40 mt-1 w-64">
                {userEmail && (
                  <p className="truncate px-2.5 pb-2 pt-1.5 text-xs text-muted" title={userEmail}>Signed in as {userEmail}</p>
                )}
                {menuActions.map(action => (
                  <button
                    key={action.key}
                    type="button"
                    onClick={() => { setMenuOpen(false); action.onSelect() }}
                    className="menu-item"
                  >
                    <span className="text-muted">{action.icon}</span>
                    {action.label}
                  </button>
                ))}
                <BoringButton />
                <div className="my-1 border-t border-line" />
                <button type="button" onClick={() => { setMenuOpen(false); onSignOut() }} className="menu-item text-danger">
                  <LogOut size={15} />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
