import { useMemo, useState } from 'react'
import { CheckCircle2, Search, Trash2 } from 'lucide-react'
import { bulkDeleteItems, type CmdbItem } from '../../lib/supabase'
import Modal, { Notice } from './Modal'
import { categoryLabel } from './categoryIcons'

export default function BulkDeleteItemsModal({ clientId, clientName, category, items, onClose, onCompleted }: {
  clientId: string
  clientName: string
  category: string
  items: CmdbItem[]
  onClose: () => void
  onCompleted: () => void | Promise<void>
}) {
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [confirmation, setConfirmation] = useState('')
  const [working, setWorking] = useState(false)
  const [deletedCount, setDeletedCount] = useState<number | null>(null)
  const [error, setError] = useState('')
  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return items
    return items.filter(item => [item.name, item.item_type, item.domain_version, item.ip, item.serial]
      .some(value => value?.toLowerCase().includes(query)))
  }, [items, search])
  const expectedConfirmation = `DELETE ${selectedIds.size}`
  const allVisibleSelected = filteredItems.length > 0 && filteredItems.every(item => selectedIds.has(item.id))
  const someVisibleSelected = filteredItems.some(item => selectedIds.has(item.id))
  const hiddenSelected = selectedIds.size - filteredItems.filter(item => selectedIds.has(item.id)).length
  const recordWord = (count: number) => (count === 1 ? 'record' : 'records')

  const toggleItem = (itemId: string) => {
    setSelectedIds(previous => {
      const next = new Set(previous)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
    setConfirmation('')
    setError('')
  }

  const toggleVisible = () => {
    setSelectedIds(previous => {
      const next = new Set(previous)
      if (allVisibleSelected) filteredItems.forEach(item => next.delete(item.id))
      else filteredItems.forEach(item => next.add(item.id))
      return next
    })
    setConfirmation('')
    setError('')
  }

  const deleteSelected = async () => {
    if (selectedIds.size === 0 || confirmation !== expectedConfirmation) return
    setWorking(true)
    setError('')
    try {
      const count = await bulkDeleteItems({
        clientId,
        category,
        itemIds: Array.from(selectedIds),
      })
      setDeletedCount(count)
      await onCompleted()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete the selected records')
    } finally {
      setWorking(false)
    }
  }

  return (
    <Modal
      title="Delete multiple records"
      subtitle={`${clientName}, ${categoryLabel(category)}`}
      icon={<Trash2 size={16} className="text-danger" />}
      closeOnBackdrop={false}
      size="lg"
      onClose={() => { if (!working) onClose() }}
      bodyClassName="p-0"
      toolbar={deletedCount === null ? (
        <div className="field-box">
          <Search size={14} className="text-muted" aria-hidden="true" />
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Filter records"
            aria-label="Filter records"
            className="w-full bg-transparent text-sm text-fg outline-none"
          />
        </div>
      ) : undefined}
      footer={deletedCount !== null ? (
        <button type="button" onClick={onClose} className="btn btn-primary">Done</button>
      ) : (
        <div className="flex w-full flex-col gap-3">
          <div>
            <label htmlFor="bulk-delete-confirm" className="field-label">
              Type <span className="font-mono font-medium text-danger">{expectedConfirmation}</span> to confirm
            </label>
            <input
              id="bulk-delete-confirm"
              value={confirmation}
              onChange={event => setConfirmation(event.target.value)}
              disabled={selectedIds.size === 0}
              autoComplete="off"
              className="field font-mono disabled:opacity-50"
            />
          </div>
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={working} className="btn">Cancel</button>
            <button
              type="button"
              onClick={() => void deleteSelected()}
              disabled={selectedIds.size === 0 || confirmation !== expectedConfirmation || working}
              className="btn btn-danger"
            >
              {working ? 'Deleting…' : `Delete ${selectedIds.size} ${recordWord(selectedIds.size)}`}
            </button>
          </div>
        </div>
      )}
    >
      {deletedCount === null && (
        <div className="border-b border-line px-5 py-3">
          <Notice tone="warn">Deleting a record also removes its stored credentials and change history. This can't be undone.</Notice>
        </div>
      )}
      {deletedCount !== null ? (
        <div className="px-5 py-8 text-center">
          <CheckCircle2 size={26} className="mx-auto text-ok" />
          <p className="mt-2 text-sm font-medium text-fg">Records deleted</p>
          <p className="mt-1 text-sm text-muted">{deletedCount} {recordWord(deletedCount)} removed.</p>
        </div>
      ) : (
        <>
          <label className="flex cursor-pointer items-center gap-3 border-b border-line px-5 py-2 text-xs text-muted hover:bg-raised/50">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              ref={element => { if (element) element.indeterminate = someVisibleSelected && !allVisibleSelected }}
              onChange={toggleVisible}
              disabled={filteredItems.length === 0 || working}
            />
            {allVisibleSelected ? 'Clear selection' : `Select all ${filteredItems.length} shown`}
            {selectedIds.size > 0 && (
              <span className="ml-auto font-medium text-fg">
                {selectedIds.size} selected{hiddenSelected > 0 && `, ${hiddenSelected} hidden by the filter`}
              </span>
            )}
          </label>
          <ul className="divide-y divide-line">
            {filteredItems.map(item => {
              const selected = selectedIds.has(item.id)
              return (
                <li key={item.id}>
                  <label className={`flex cursor-pointer items-start gap-3 px-5 py-2.5 transition-colors ${selected ? 'bg-danger/10' : 'hover:bg-raised/50'}`}>
                    <input type="checkbox" checked={selected} onChange={() => toggleItem(item.id)} disabled={working} className="mt-0.5" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-fg">{item.name || 'Unnamed record'}</span>
                      <span className="block truncate text-xs text-muted">
                        {[item.item_type, item.domain_version || item.ip].filter(Boolean).join(', ') || 'No other details'}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          {filteredItems.length === 0 && (
            <p className="py-8 text-center text-sm text-muted">No records match this filter.</p>
          )}
        </>
      )}
    </Modal>
  )
}
