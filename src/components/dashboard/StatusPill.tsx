import { AlertTriangle, CheckCircle2, CircleDashed, MinusCircle, XCircle, type LucideIcon } from 'lucide-react'

const STATUS: Record<string, { tone: string; Icon: LucideIcon }> = {
  'OK': { tone: 'text-ok', Icon: CheckCircle2 },
  'Expiring': { tone: 'text-warn', Icon: AlertTriangle },
  'Expired': { tone: 'text-danger', Icon: XCircle },
  'No date': { tone: 'text-muted', Icon: CircleDashed },
  'Not required': { tone: 'text-muted', Icon: MinusCircle },
}

/** Expiration state. Always icon + label, never color alone. */
export default function StatusPill({ status }: { status: string }) {
  const { tone, Icon } = STATUS[status] ?? STATUS['No date']
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] font-medium ${tone}`}>
      <Icon size={12} aria-hidden="true" />
      {status}
    </span>
  )
}
