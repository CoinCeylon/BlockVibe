import type { VerificationRequirementRecord } from '../../types/verification'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge, Card, CardHeader, CardTitle } from '../ui'
import { VerificationStatusBadge } from './VerificationStatusBadge'

export interface ProofResultCardProps {
  requirement: VerificationRequirementRecord
}

export function ProofResultCard({ requirement }: ProofResultCardProps) {
  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <CardHeader className="mb-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{requirement.requirementName}</CardTitle>
            <Badge variant="neutral" size="sm">
              {requirement.credentialSourceType}
            </Badge>
          </div>
        </CardHeader>
        <VerificationStatusBadge status={requirement.status} />
      </div>

      <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-[#64748B]">Expected Condition</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {requirement.requiredCondition}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Disclosed Public Assertion</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {requirement.publicConditionDescription}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Proof Verification Source</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {requirement.proofSourceLabel}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Issuer Information</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {requirement.issuerName ?? 'Not supplied (Pending Midnight issuer)'}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Network Information</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {requirement.networkLabel ?? 'Offline Demo Mode'}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Verification Timestamp</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {formatDateTime(requirement.updatedAt)}
          </dd>
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <dt className="text-[#64748B]">Midnight Proof / Transaction Reference</dt>
          <dd className="mt-0.5 font-mono text-[#64748B]">
            {requirement.midnightProofReference ||
            requirement.midnightTransactionReference
              ? `${requirement.midnightProofReference ?? ''} ${requirement.midnightTransactionReference ?? ''}`
              : 'Not available — only populated when returned by live Midnight integration'}
          </dd>
        </div>
      </dl>
    </Card>
  )
}
