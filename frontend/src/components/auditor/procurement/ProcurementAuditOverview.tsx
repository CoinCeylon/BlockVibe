import type { ProcurementAuditDetailData } from '../../../types/audit'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { formatTada } from '../../../utils/transactionFormatters'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'

interface ProcurementAuditOverviewProps {
  detail: ProcurementAuditDetailData
}

export function ProcurementAuditOverview({
  detail,
}: ProcurementAuditOverviewProps) {
  const {
    summary,
    publishedRules,
    aiReviewCount,
    verifiedChecksCount,
    failedOrPendingChecksCount,
    integrityStatusLabel,
    evaluatedCount,
    excludedSubmissions,
    awardDecision,
    deliverySummary,
    settlementSummary,
  } = detail

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="md" className="border-[#E2E8F0] bg-white">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Published Tender Rules &amp; Scope
            </h3>
            <Badge variant="navy">Application Demo Record</Badge>
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#64748B]">Maximum Budget</dt>
              <dd className="font-semibold text-[#0F172A]">
                {formatLkr(publishedRules.maxBudgetLkr)}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Selection Method</dt>
              <dd className="font-semibold text-[#0F172A]">
                {publishedRules.evaluationMethod}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Submission Deadline</dt>
              <dd className="font-medium text-[#0F172A]">
                {formatDateShort(publishedRules.submissionDeadline)}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Delivery Threshold</dt>
              <dd className="font-medium text-[#0F172A]">
                Max {publishedRules.maxDeliveryDays} days • Min{' '}
                {publishedRules.minWarrantyYears} yr warranty
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[#64748B]">Delivery Location</dt>
              <dd className="font-medium text-[#0F172A]">
                {publishedRules.deliveryLocation}
              </dd>
            </div>
          </dl>
        </Card>

        <Card padding="md" className="border-[#E2E8F0] bg-white">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Verification &amp; Quotation Integrity Summary
            </h3>
            <Badge variant="blue">Simulated ZK / Local Hash</Badge>
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#64748B]">Submitted Quotations</dt>
              <dd className="font-semibold text-[#0F172A]">
                {summary.submittedQuotationCount} (Evaluated: {evaluatedCount})
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">AI Document Summaries</dt>
              <dd className="font-semibold text-[#0F172A]">
                {aiReviewCount} review record(s)
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Eligibility Verification Checks</dt>
              <dd className="font-semibold text-[#0F172A]">
                {verifiedChecksCount} verified • {failedOrPendingChecksCount}{' '}
                pending/failed
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Quotation Integrity Check</dt>
              <dd className="font-medium text-[#0F172A]">
                {integrityStatusLabel}
              </dd>
            </div>
          </dl>
          {excludedSubmissions.length > 0 ? (
            <div className="mt-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <p className="font-semibold text-[#0F172A]">
                Excluded Submissions ({excludedSubmissions.length})
              </p>
              <ul className="mt-1 space-y-1 text-[#64748B]">
                {excludedSubmissions.map((ex) => (
                  <li key={ex.submissionReference}>
                    {ex.submissionReference}: {ex.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card padding="md" className="border-[#E2E8F0] bg-white">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Award Decision (Authorized View)
          </h3>
          <dl className="mt-3 space-y-2 text-xs">
            <div>
              <dt className="text-[#64748B]">Award Status</dt>
              <dd className="font-semibold text-[#0F172A]">
                {awardDecision.isAwarded
                  ? `${awardDecision.contractReference} Awarded`
                  : 'Not Awarded (Losing/sealed bids remain confidential)'}
              </dd>
            </div>
            {awardDecision.awardedSupplierName ? (
              <div>
                <dt className="text-[#64748B]">Selected Supplier</dt>
                <dd className="font-semibold text-[#0F172A]">
                  {awardDecision.awardedSupplierName}
                </dd>
              </div>
            ) : null}
            {awardDecision.awardedAmountLkr !== null ? (
              <div>
                <dt className="text-[#64748B]">Contract Value</dt>
                <dd className="font-semibold text-[#059669]">
                  {formatLkr(awardDecision.awardedAmountLkr)}
                </dd>
              </div>
            ) : null}
          </dl>
        </Card>

        <Card padding="md" className="border-[#E2E8F0] bg-white">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Delivery Inspection Summary
          </h3>
          <dl className="mt-3 space-y-2 text-xs">
            <div>
              <dt className="text-[#64748B]">Delivery Reference</dt>
              <dd className="font-mono font-semibold text-[#0F172A]">
                {deliverySummary.deliveryReference ?? 'Not initialized'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Delivery Status</dt>
              <dd className="font-semibold text-[#0F172A]">
                {deliverySummary.status}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Inspection / Decision</dt>
              <dd className="text-[#64748B]">
                {deliverySummary.acceptedBy
                  ? `Accepted by ${deliverySummary.acceptedBy}`
                  : deliverySummary.rejectionReason ||
                    deliverySummary.inspectionOutcome ||
                    'Awaiting buyer inspection'}
              </dd>
            </div>
          </dl>
        </Card>

        <Card padding="md" className="border-[#E2E8F0] bg-white">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Escrow &amp; Settlement Summary
          </h3>
          <dl className="mt-3 space-y-2 text-xs">
            <div>
              <dt className="text-[#64748B]">Escrow Reference</dt>
              <dd className="font-mono font-semibold text-[#0F172A]">
                {settlementSummary.escrowReference ?? 'Not initialized'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Settlement Status</dt>
              <dd className="font-semibold text-[#0F172A]">
                {settlementSummary.status}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Test Settlement / Ref</dt>
              <dd className="text-[#64748B]">
                {settlementSummary.settlementAmountTada !== null
                  ? `${formatTada(settlementSummary.settlementAmountTada)} (${settlementSummary.network})`
                  : 'N/A'}
                {settlementSummary.latestRef
                  ? ` • ${settlementSummary.latestRef}`
                  : ''}
              </dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  )
}
