export type CmdbImportRow = {
  client: string
  category: string
  item_type: string
  name: string
  domain_version: string
  role_use: string
  vendor: string
  branch: string
  qty: string
  ip: string
  serial: string
  email: string
  expiration_date: string
  expiration_not_required: string
  notes: string
  process: string
  process_stale_days: string
}

export const CMDB_CSV_COLUMNS: Array<keyof CmdbImportRow> = [
  'client', 'category', 'item_type', 'name', 'domain_version', 'role_use', 'vendor', 'branch', 'qty',
  'ip', 'serial', 'email', 'expiration_date', 'expiration_not_required', 'notes', 'process', 'process_stale_days',
]

// Spreadsheet apps run cells that start with these characters as formulas.
const FORMULA_PREFIX = /^[=+\-@\t\r]/

export const escapeCsv = (value: unknown) => {
  let text = String(value ?? '').replace(/\r?\n/g, ' ')
  if (FORMULA_PREFIX.test(text)) text = `'${text}`
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Reverses the formula guard added by `escapeCsv` so exported files re-import unchanged. */
export const unescapeCsvValue = (value: string) =>
  value.startsWith("'") && FORMULA_PREFIX.test(value.slice(1)) ? value.slice(1) : value

export const parseCsvBoolean = (value: string) =>
  ['true', 'yes', 'si', 'sí', '1'].includes(value.trim().toLowerCase())

/** True only for a real calendar date in YYYY-MM-DD form. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function parseCsvLine(line: string): string[] {
  const values: string[] = []
  let current = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (char === ',' && !quoted) {
      values.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  values.push(current.trim())
  return values
}

export function parseCsv(text: string): CmdbImportRow[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim())
  if (lines.length < 2) return []
  const headers = parseCsvLine(lines[0]).map(header => header.trim().toLowerCase())
  return lines.slice(1).map(line => {
    const values = parseCsvLine(line)
    return Object.fromEntries(CMDB_CSV_COLUMNS.map(column => {
      const index = headers.indexOf(column)
      return [column, index >= 0 ? unescapeCsvValue(values[index] ?? '') : '']
    })) as CmdbImportRow
  })
}
