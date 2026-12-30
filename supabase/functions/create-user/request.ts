export type NewUser = {
  email: string
  name: string
  dsRole: string
  tik: { area: string; role: string } | null
}

/** Validates the request body; returns the message to show when it is not valid. */
export function parseNewUser(body: unknown): NewUser | string {
  const input = (body ?? {}) as Record<string, unknown>
  const email = String(input.email ?? '').trim().toLowerCase()
  const name = String(input.name ?? '').trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email.'
  if (!name) return 'Enter a name.'

  // Tik users always have DS access too, so the DS role is required.
  const dsRole = String(input.dsRole ?? '')
  if (!['superuser', 'admin', 'viewer'].includes(dsRole)) return 'Invalid DS role.'

  const tikInput = input.tik as Record<string, unknown> | null | undefined
  const tik = tikInput ? { area: String(tikInput.area), role: String(tikInput.role) } : null
  if (tik && !['servers', 'helpdesk'].includes(tik.area)) return 'Invalid Tik team.'
  if (tik && !['agent', 'supervisor', 'viewer'].includes(tik.role)) return 'Invalid Tik role.'

  return { email, name, dsRole, tik }
}
