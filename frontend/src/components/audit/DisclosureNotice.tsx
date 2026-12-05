import { Eye, Info } from 'lucide-react'
import { Badge } from '../ui/Badge'

interface DisclosureNoticeProps {
  title?: string
  description: string
  readOnly?: boolean
}

export function DisclosureNotice({
  title = 'Read-Only Oversight & Demo Data Distinction',
  description,
  readOnly = true,
}: DisclosureNoticeProps) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#64748B]">
      {readOnly ? (
        <Eye
          className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
          aria-hidden="true"
        />
      ) : (
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-[#0F172A]"
          aria-hidden="true"
        />
      )}
      <div className="flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#0F172A]">{title}</span>
          {readOnly ? <Badge variant="blue">Read-Only Access</Badge> : null}
          <Badge variant="navy">Demo Mode</Badge>
        </div>
        <p className="mt-1">{description}</p>
      </div>
    </div>
  )
}
