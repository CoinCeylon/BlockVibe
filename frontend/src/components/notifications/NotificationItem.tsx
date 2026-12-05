import { AlertTriangle, CheckCircle2, Info, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { WorkspaceNotificationItem } from '../../types/notification'
import { formatDateTime } from '../../utils/tenderFormatters'

interface NotificationItemProps {
  item: WorkspaceNotificationItem
  onNavigate: (id: string) => void
}

export function NotificationItem({ item, onNavigate }: NotificationItemProps) {
  const Icon =
    item.severity === 'success'
      ? CheckCircle2
      : item.severity === 'warning'
        ? AlertTriangle
        : item.severity === 'action'
          ? Zap
          : Info

  const iconTone =
    item.severity === 'success'
      ? 'text-[#059669]'
      : item.severity === 'warning'
        ? 'text-amber-600'
        : item.severity === 'action'
          ? 'text-[#2563EB]'
          : 'text-[#64748B]'

  return (
    <Link
      to={item.href}
      onClick={() => onNavigate(item.id)}
      className={`block rounded-xl border p-2.5 text-xs transition hover:border-[#10B981] ${
        item.read
          ? 'border-[#E2E8F0] bg-white opacity-75'
          : 'border-[#E2E8F0] bg-[#F8FAFC]'
      }`}
    >
      <div className="flex items-start gap-2">
        <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${iconTone}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#0F172A]">{item.title}</p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">{item.description}</p>
          <p className="mt-1 text-[10px] text-slate-400">
            {formatDateTime(item.timestamp)}
          </p>
        </div>
      </div>
    </Link>
  )
}
