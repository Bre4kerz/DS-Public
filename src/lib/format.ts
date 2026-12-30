/** Dates in one fixed English format (YYYY-MM-DD, 24h) regardless of the OS locale. */
const DATE_TIME = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })
const DATE_ONLY = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short' })
export const formatDateTime = (value: string | number | Date) => DATE_TIME.format(new Date(value))
export const formatDate = (value: string | number | Date) => DATE_ONLY.format(new Date(value))
