import { ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react'
import type { VerificationRequirementRecord } from '../../types/verification'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge, Button, Card } from '../ui'
import type { BadgeVariant } from '../ui'
import { VerificationStatusBadge } from './VerificationStatusBadge'

export interface VerificationRequirementCardProps {
  requirement: VerificationRequirementRecord
  isBusy?: boolean
  onRequestVerification: (requirement: VerificationRequirementRecord) => void
}

const SOURCE_BADGE_MAP: Record<
  VerificationRequirementRecord['credentialSourceType'],
  BadgeVariant
> = {
  'Authenticated Credential': 'blue',
  'Self-Declared Information': 'amber',
  'Commercial Offer Requirement': 'neutral',
}

export function VerificationRequirementCard({
  requirement,
  isBusy = false,
  onRequestVerification,
}: VerificationRequirementCardProps) {
  const canRetry =
    requirement.status === 'Failed' ||
    requirement.status === 'Service Unavailable' ||
    requirement.status === 'Expired'

  return (
    <Card variant="default" padding="md" className="flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <span className="font-mono text-[11px] font-semibold text-[#059669]">
              {requirement.tenderReference} · {requirement.quotationReference}
            </span>
            <h3 className="text-base font-bold text-[#0F172A]">
              {requirement.requirementName}
            </h3>
          </div>
          <VerificationStatusBadge status={requirement.status} />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Badge
            variant={SOURCE_BADGE_MAP[requirement.credentialSourceType]}
            size="sm"
          >
            {requirement.credentialSourceType}
          </Badge>
          <span className="text-[11px] text-[#64748B]">
            Evidence: {requirement.evidenceType}
          </span>
        </div>

        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
          <p className="text-[#64748B]">Required Condition</p>
          <p className="mt-0.5 font-semibold text-[#0F172A]">
            {requirement.requiredCondition}
          </p>
        </div>

        {requirement.failureOrReviewReason && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {requirement.failureOrReviewReason}
          </p>
        )}

        <p className="mt-3 text-[11px] text-[#64748B]">
          Source: {requirement.proofSourceLabel} · Updated{' '}
          {formatDateTime(requirement.updatedAt)}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-end border-t border-[#E2E8F0] pt-3">
        <Button
          type="button"
          variant={
            requirement.status === 'Verified'
              ? 'outline'
              : canRetry
                ? 'danger'
                : 'primary'
          }
          size="sm"
          disabled={isBusy}
          onClick={() => onRequestVerification(requirement)}
          leftIcon={
            canRetry ? (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )
          }
          rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          {requirement.status === 'Verified'
            ? 'Inspect / Re-verify'
            : canRetry
              ? 'Retry Verification'
              : 'Request Verification'}
        </Button>
      </div>
    </Card>
  )
}
