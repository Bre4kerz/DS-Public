import { describe, expect, it } from 'vitest'
import { passkeyErrorMessage } from './passkeys'

describe('passkey error messages', () => {
  it('stays quiet when the person closes the browser prompt', () => {
    expect(passkeyErrorMessage(Object.assign(new Error('The operation either timed out or was not allowed.'), { name: 'NotAllowedError' }))).toBe('')
    expect(passkeyErrorMessage(Object.assign(new Error('aborted'), { name: 'AbortError' }))).toBe('')
  })

  it('explains Supabase passkey error codes', () => {
    expect(passkeyErrorMessage({ code: 'passkey_disabled', message: 'x' })).toMatch(/not enabled/)
    expect(passkeyErrorMessage({ code: 'webauthn_credential_exists' })).toMatch(/already has a passkey/)
    expect(passkeyErrorMessage({ code: 'webauthn_challenge_expired' })).toMatch(/expired/)
  })

  it('explains why passkeys fail outside example.com', () => {
    expect(passkeyErrorMessage(Object.assign(new Error('The RP ID "example.com" is invalid for this domain'), { name: 'SecurityError' })))
      .toMatch(/only work on the domain configured/)
  })

  it('falls back to the original message', () => {
    expect(passkeyErrorMessage(new Error('Network down'))).toBe('Network down')
  })
})
