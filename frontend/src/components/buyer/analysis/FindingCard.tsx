import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import type {
  DocumentFinding,
  FindingResolutionStatus,
  FindingSeverity,
} from '../../../types/analysis'
import { Badge, Button } from '../../ui'
import type { BadgeVariant } from '../../ui'

export interface FindingCardProps {
  finding: DocumentFinding
  isBusy: boolean
  onUpdateStatus: (
    findingId: string,
    status: FindingResolutionStatus,
  ) => Promise<void>
}

const SEVERITY_MAP: Record<
  FindingSeverity,
  { variant: BadgeVariant; icon: typeof AlertTriangle }
> = {
  Critical: { variant: 'red', icon: XCircle },
  Warning: { variant: 'amber', icon: AlertTriangle },
  Information: { variant: 'blue', icon: Info },
}

const RESOLUTION_MAP: Record<FindingResolutionStatus, BadgeVariant> = {
  Open: 'amber',
  Acknowledged: 'blue',
  Resolved: 'emerald',
}

export function FindingCard({
  finding,
  isBusy,
  onUpdateStatus,
}: FindingCardProps) {
  const sev = SEVERITY_MAP[finding.severity]
  const SevIcon = sev.icon

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge
            variant={sev.variant}
            size="sm"
            icon={<SevIcon className="h-3 w-3" aria-hidden="true" />}
          >
            {finding.severity}
          </Badge>
          <h3 className="text-sm font-semibold text-[#0F172A]">
            {finding.title}
          </h3>
        </div>
        <Badge variant={RESOLUTION_MAP[finding.resolutionStatus]} size="sm">
          {finding.resolutionStatus}
        </Badge>
      </div>

      <p className="mt-2 leading-relaxed text-[#64748B]">
        {finding.description}
      </p>

      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
        <span>
          Affected Field:{' '}
          <strong className="font-mono text-[#0F172A]">
            {finding.affectedField}
          </strong>
        </span>
        {finding.evidenceReference && (
          <span>Evidence: {finding.evidenceReference}</span>
        )}
      </div>

      <p className="mt-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] text-[#0F172A]">
        <strong>Recommended Review Action:</strong> {finding.recommendedAction}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {finding.resolutionStatus !== 'Acknowledged' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => void onUpdateStatus(finding.id, 'Acknowledged')}
          >
            Acknowledge
          </Button>
        )}
        {finding.resolutionStatus !== 'Resolved' && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => void onUpdateStatus(finding.id, 'Resolved')}
            leftIcon={
              <CheckCircle2
                className="h-3.5 w-3.5 text-[#10B981]"
                aria-hidden="true"
              />
            }
          >
            Mark Resolved
          </Button>
        )}
      </div>
    </div>
  )
}
