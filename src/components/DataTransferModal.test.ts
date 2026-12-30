import { describe, expect, it } from 'vitest'
import { escapeCsv, isValidIsoDate, parseCsv, parseCsvLine } from '../lib/csv'

describe('CMDB CSV parser', () => {
  it('parses escaped commas and quotes', () => {
    expect(parseCsvLine('"Client, Inc.","License ""A"""')).toEqual([
      'Client, Inc.',
      'License "A"',
    ])
  })

  it('maps supported headers and ignores unknown columns', () => {
    const rows = parseCsv([
      'client,category,name,qty,unknown',
      'Acme,Licenses,Microsoft 365,10,value',
    ].join('\n'))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      client: 'Acme',
      category: 'Licenses',
      name: 'Microsoft 365',
      qty: '10',
    })
  })

  it('neutralizes spreadsheet formulas on export and restores them on import', () => {
    expect(escapeCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(escapeCsv('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(escapeCsv('Plain value')).toBe('Plain value')
    const rows = parseCsv(['client,category,name,notes', `Acme,Licenses,Office,${escapeCsv('=1+1')}`].join('\n'))
    expect(rows[0].notes).toBe('=1+1')
  })

  it('accepts only real calendar dates', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true)
    expect(isValidIsoDate('2026-13-45')).toBe(false)
    expect(isValidIsoDate('2026-02-30')).toBe(false)
  })
})
