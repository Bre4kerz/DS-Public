import { useMemo, useState } from 'react'
import { ArrowUpDown, Download, FileUp, RefreshCw } from 'lucide-react'
import { supabase, getItemStatus, type CmdbItem } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { ClientWithItems } from '../hooks/useCmdbData'
import Modal, { Notice } from './dashboard/Modal'
import {
  CMDB_CSV_COLUMNS as COLUMNS,
  escapeCsv,
  isValidIsoDate,
  parseCsv,
  parseCsvBoolean,
  type CmdbImportRow as ImportRow,
} from '../lib/csv'

type Props = {
  clients: ClientWithItems[]
  items: CmdbItem[]
  canImport: boolean
  onClose: () => void
  onImported: () => Promise<void>
}

export default function DataTransferModal({ clients, items, canImport, onClose, onImported }: Props) {
  const { user } = useAuth()
  const [rows, setRows] = useState<ImportRow[]>([])
  const [fileName, setFileName] = useState('')
  const [importing, setImporting] = useState(false)
  const [message, setMessage] = useState('')

  const errors = useMemo(() => rows.flatMap((row, index) => {
    const rowErrors: string[] = []
    if (!row.client) rowErrors.push(`Row ${index + 2}: client is required`)
    if (!row.category) rowErrors.push(`Row ${index + 2}: category is required`)
    if (!row.name) rowErrors.push(`Row ${index + 2}: name is required`)
    if (row.qty && (!Number.isInteger(Number(row.qty)) || Number(row.qty) < 0)) {
      rowErrors.push(`Row ${index + 2}: qty must be a non-negative integer`)
    }
    if (row.expiration_date && !isValidIsoDate(row.expiration_date)) {
      rowErrors.push(`Row ${index + 2}: expiration_date must be a valid YYYY-MM-DD date`)
    }
    return rowErrors
  }), [rows])

  const exportCsv = () => {
    const header = COLUMNS.join(',')
    const lines = items.map(item => {
      const client = clients.find(candidate => candidate.id === item.client_id)
      const row: ImportRow = {
        client: client?.name ?? '',
        category: item.category ?? '',
        item_type: item.item_type ?? '',
        name: item.name ?? '',
        domain_version: item.domain_version ?? '',
        role_use: item.role_use ?? '',
        vendor: item.vendor ?? '',
        branch: item.branch ?? '',
        qty: String(item.qty ?? 1),
        ip: item.ip ?? '',
        serial: item.serial ?? '',
        email: item.email ?? '',
        expiration_date: item.expiration_date ?? '',
        expiration_not_required: item.expiration_not_required ? 'true' : 'false',
        notes: item.notes ?? '',
        process: item.process ?? '',
        process_stale_days: String(item.process_stale_days ?? 5),
      }
      return COLUMNS.map(column => escapeCsv(row[column])).join(',')
    })
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `cmdb-export-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  // Client names in the file that don't exist yet; the import creates them.
  const newClientNames = useMemo(() => {
    const known = new Set(clients.map(client => client.name.trim().toLowerCase()))
    return [...new Set(rows.map(row => row.client.trim()).filter(Boolean))]
      .filter(name => !known.has(name.toLowerCase()))
  }, [rows, clients])

  const readFile = async (file?: File) => {
    if (!file) return
    setFileName(file.name)
    setMessage('')
    setRows(parseCsv(await file.text()))
  }

  const importCsv = async () => {
    if (!canImport || rows.length === 0 || errors.length > 0) return
    setImporting(true)
    setMessage('')
    try {
      const clientIds = new Map(clients.map(client => [client.name.trim().toLowerCase(), client.id]))
      for (const clientName of [...new Set(rows.map(row => row.client.trim()))]) {
        const key = clientName.toLowerCase()
        if (clientIds.has(key)) continue
        const { data, error } = await supabase.from('cmdb_clients')
          .insert({ name: clientName }).select('id').single()
        if (error) throw error
        clientIds.set(key, data.id)
      }

      const existing = new Set(items.map(item =>
        `${item.client_id}|${item.category}|${item.name}|${item.serial ?? ''}`.toLowerCase(),
      ))
      const payload = rows.flatMap(row => {
        const clientId = clientIds.get(row.client.trim().toLowerCase())
        if (!clientId) return []
        const key = `${clientId}|${row.category}|${row.name}|${row.serial}`.toLowerCase()
        if (existing.has(key)) return []
        existing.add(key)
        const expirationNotRequired = parseCsvBoolean(row.expiration_not_required)
        const expirationDate = expirationNotRequired ? null : row.expiration_date || null
        return [{
          client_id: clientId,
          category: row.category,
          type: row.category,
          item_type: row.item_type,
          name: row.name,
          domain_version: row.domain_version,
          role_use: row.role_use,
          vendor: row.vendor,
          branch: row.branch,
          qty: Number(row.qty || 1),
          ip: row.ip,
          serial: row.serial,
          email: row.email,
          expiration_date: expirationDate,
          expiration_not_required: expirationNotRequired,
          status: getItemStatus(expirationDate, expirationNotRequired),
          updated_by: user?.email ?? '',
          notes: row.notes,
          process: row.process,
          process_updated_at: row.process ? new Date().toISOString() : null,
          process_stale_days: Math.min(365, Math.max(1, Number.parseInt(row.process_stale_days, 10) || 5)),
          updated_at: new Date().toISOString(),
        }]
      })
      if (payload.length > 0) {
        const { error } = await supabase.from('cmdb_items').insert(payload)
        if (error) throw error
      }
      await onImported()
      const skipped = rows.length - payload.length
      setMessage(`Import completed: ${payload.length} added, ${skipped} ${skipped === 1 ? 'was a duplicate' : 'were duplicates'} and skipped.`)
      setRows([])
      setFileName('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  const importSucceeded = message.startsWith('Import completed')
  return (
    <Modal
      title="Import and export"
      subtitle="CSV files never include credentials or other secret values."
      icon={<ArrowUpDown size={16} />}
      size="xl"
      onClose={() => { if (!importing) onClose() }}
      footer={canImport ? (
        <>
          <button type="button" onClick={onClose} disabled={importing} className="btn">Close</button>
          <button type="button" onClick={() => void importCsv()} disabled={importing || rows.length === 0 || errors.length > 0} className="btn btn-primary">
            {importing && <RefreshCw size={14} className="animate-spin" />}
            Import {rows.length > 0 ? `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}` : 'rows'}
          </button>
        </>
      ) : undefined}
    >
      <div className="space-y-5">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-bg/60 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-fg">Export</h3>
            <p className="text-xs text-muted">Downloads the {items.length.toLocaleString('en-US')} records you can see as a CSV file.</p>
          </div>
          <button type="button" onClick={exportCsv} disabled={items.length === 0} className="btn">
            <Download size={14} />
            Export CSV
          </button>
        </section>

        {canImport && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-fg">Import</h3>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-control border border-dashed border-line px-4 py-8 text-center transition-colors hover:border-accent hover:bg-raised/40 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40">
              <FileUp size={20} className="text-muted" />
              <span className="text-sm font-medium text-fg">{fileName || 'Choose a CSV file'}</span>
              <span className="text-xs text-muted">Use the same columns as the export. Existing records are skipped.</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={event => {
                  void readFile(event.target.files?.[0])
                  // Reset so choosing the same file again still triggers a read.
                  event.target.value = ''
                }}
              />
            </label>
            {rows.length > 0 && (
              <div className="space-y-3">
                <p className="text-sm text-fg">
                  {rows.length} {rows.length === 1 ? 'row' : 'rows'} found
                  {errors.length > 0 && <span className="text-danger">, {errors.length} {errors.length === 1 ? 'problem' : 'problems'} to fix before importing</span>}
                </p>
                {newClientNames.length > 0 && (
                  <Notice tone="warn">
                    {newClientNames.length} new {newClientNames.length === 1 ? 'client' : 'clients'} will be created: {newClientNames.slice(0, 6).join(', ')}{newClientNames.length > 6 ? `, and ${newClientNames.length - 6} more` : ''}. Check the spelling if you expected existing clients.
                  </Notice>
                )}
                {errors.length > 0 && (
                  <ul className="max-h-36 space-y-0.5 overflow-y-auto rounded-control border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
                    {errors.map(error => <li key={error}>{error}</li>)}
                  </ul>
                )}
                <div className="overflow-x-auto rounded-control border border-line">
                  <table className="w-full min-w-[700px] text-xs">
                    <caption className="sr-only">First 10 rows of the file</caption>
                    <thead className="bg-raised/50 text-muted">
                      <tr>{COLUMNS.slice(0, 7).map(column => <th key={column} className="px-3 py-2 text-left font-medium">{column.replace(/_/g, ' ')}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {rows.slice(0, 10).map((row, index) => (
                        <tr key={index}>
                          {COLUMNS.slice(0, 7).map(column => <td key={column} className="max-w-40 truncate px-3 py-2 text-fg">{row[column]}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}
        {message && <Notice tone={importSucceeded ? 'ok' : 'danger'}>{message}</Notice>}
      </div>
    </Modal>
  )
}