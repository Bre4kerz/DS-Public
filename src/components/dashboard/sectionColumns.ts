export type SectionColumnKey = 'type' | 'brand' | 'primaryDetail' | 'secondaryDetail' | 'identifier' | 'serial' | 'expires' | 'status' | 'process'

export const DEFAULT_SECTION_COLUMNS: Record<SectionColumnKey, boolean> = {
  type: true,
  brand: true,
  primaryDetail: true,
  secondaryDetail: true,
  identifier: true,
  serial: true,
  expires: true,
  status: true,
  process: true,
}
