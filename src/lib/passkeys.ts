/** True when the browser can run WebAuthn ceremonies at all. */
export const passkeysSupported = () =>
  typeof window !== 'undefined' && typeof window.PublicKeyCredential === 'function'

/**
 * Message for a passkey error, or '' when the person simply closed the browser prompt
 * (nothing to report). Codes from Supabase Auth's passkey API.
 */
export function passkeyErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code ?? '') : ''
  const name = typeof error === 'object' && error && 'name' in error ? String((error as { name?: unknown }).name ?? '') : ''
  const message = error instanceof Error ? error.message : String(error ?? '')

  if (name === 'NotAllowedError' || name === 'AbortError' || /not allowed|cancel|abort|timed out/i.test(message)) return ''
  // The browser only allows the passkey on example.com and its subdomains (Supabase RP ID),
  // so a local or preview address gets "The RP ID ... is invalid for this domain".
  if (name === 'SecurityError' || /RP ID .*invalid/i.test(message)) {
    return 'Passkeys only work on the domain configured in Supabase. Open the dashboard there to use one.'
  }
  switch (code) {
    case 'passkey_disabled': return 'Passkeys are not enabled yet. Ask the administrator.'
    case 'webauthn_credential_exists': return 'This device already has a passkey for your account.'
    case 'webauthn_credential_not_found': return 'This passkey is not registered. Sign in with your password and add it again.'
    case 'webauthn_challenge_expired':
    case 'webauthn_challenge_not_found': return 'The request expired. Try again.'
    case 'too_many_passkeys': return 'You reached the maximum number of passkeys. Remove one first.'
    case 'email_not_confirmed': return 'Your email is not confirmed yet.'
    case 'user_banned': return 'This account is disabled.'
    default: return message || 'The passkey could not be used. Try again.'
  }
}
