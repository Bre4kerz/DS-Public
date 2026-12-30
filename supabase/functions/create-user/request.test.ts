import { describe, expect, it } from 'vitest'
import { parseNewUser } from './request'

const base = { email: ' Ana@Example.com ', name: ' Ana ', dsRole: 'viewer', tik: null }

describe('parseNewUser', () => {
  it('normalizes the email and name', () => {
    expect(parseNewUser(base)).toEqual({ email: 'ana@example.com', name: 'Ana', dsRole: 'viewer', tik: null })
  })
  it('accepts Tik access', () => {
    const tik = { area: 'helpdesk', role: 'viewer' }
    expect(parseNewUser({ ...base, tik })).toMatchObject({ dsRole: 'viewer', tik })
  })
  it.each([
    null,
    { ...base, email: 'ana' },
    { ...base, name: ' ' },
    { ...base, dsRole: 'owner' },
    { ...base, dsRole: null },
    { ...base, tik: { area: 'sales', role: 'agent' } },
    { ...base, tik: { area: 'servers', role: 'admin' } },
  ])('rejects %j', body => {
    expect(parseNewUser(body)).toBeTypeOf('string')
  })
})
