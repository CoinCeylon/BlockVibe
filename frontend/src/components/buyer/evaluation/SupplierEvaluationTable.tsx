import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  XCircle,
} from 'lucide-react'
import { Fragment, useState } from 'react'
import type {
  ComplianceCheckOutcome,
  SupplierEvaluationRow,
} from '../../../types/evaluation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from '../../ui'
import { DisqualificationReasons } from './DisqualificationReasons'
import { EvaluationResultDetails } from './EvaluationResultDetails'

export interface SupplierEvaluationTableProps {
  rows: SupplierEvaluationRow[]
  isSimulated?: boolean
}

function CellOutcome({ outcome }: { outcome: ComplianceCheckOutcome }) {
  if (outcome === 'Passed') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-[#059669]">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Pass
      </span>
    )
  }
  if (outcome === 'Failed') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-red-600">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Fail
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      {outcome}
    </span>
  )
}

export function SupplierEvaluationTable({
  rows,
  isSimulated = true,
}: SupplierEvaluationTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="border-b border-[#E2E8F0] px-5 py-4">
        <CardHeader className="mb-0">
          <CardTitle>Deterministic Bid Evaluation Matrix</CardTitle>
          <CardDescription>
            {isSimulated
              ? 'Simulated evaluation (provisional policy draft-1) across closed accepted bids. Evaluation outcomes remain separate from Midnight ZK verification.'
              : 'Backend evaluation rankings across closed accepted bids. Evaluation outcomes remain separate from Midnight ZK verification.'}
          </CardDescription>
        </CardHeader>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1060px] text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold tracking-wide text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3.5">Supplier &amp; Ref</th>
              <th className="px-3 py-3.5">Amount</th>
              <th className="px-3 py-3.5">Qty</th>
              <th className="px-3 py-3.5">Warranty</th>
              <th className="px-3 py-3.5">Delivery</th>
              <th className="px-3 py-3.5">Technical</th>
              <th className="px-3 py-3.5">Eligibility</th>
              <th className="px-3 py-3.5">Integrity</th>
              <th className="px-3 py-3.5">Final Status</th>
              <th className="px-3 py-3.5">Rank</th>
              <th className="px-4 py-3.5">Notes / Reasons</th>
              <th className="px-5 py-3.5 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rows.map((row) => {
              const isExpanded = expandedId === row.quotationId

              return (
                <Fragment key={row.quotationId}>
                  <tr
                    className={
                      row.rank === 1
                        ? 'bg-emerald-50/40'
                        : 'hover:bg-[#F8FAFC]/80'
                    }
                  >
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#0F172A]">
                        {row.supplierName}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                        {row.quotationReference} · {row.submissionReference}
                        {typeof row.submissionSequence === 'number'
                          ? ` · Seq #${row.submissionSequence}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-3 py-4 font-bold whitespace-nowrap text-[#0F172A]">
                      {formatLkr(row.quotedAmountLkr)}
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <CellOutcome outcome={row.quantityCompliance} />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <CellOutcome outcome={row.warrantyCompliance} />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <CellOutcome outcome={row.deliveryCompliance} />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <CellOutcome outcome={row.technicalCompliance} />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <CellOutcome outcome={row.eligibilityVerificationStatus} />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <CellOutcome outcome={row.quotationIntegrityStatus} />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      {row.finalStatus === 'Qualified' ? (
                        <Badge
                          variant="emerald"
                          size="sm"
                          icon={
                            <CheckCircle2
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          }
                        >
                          Eligible
                        </Badge>
                      ) : row.finalStatus === 'Disqualified' ? (
                        <Badge
                          variant="red"
                          size="sm"
                          icon={<XCircle className="h-3 w-3" aria-hidden="true" />}
                        >
                          Disqualified
                        </Badge>
                      ) : (
                        <Badge
                          variant="amber"
                          size="sm"
                          icon={<Clock className="h-3 w-3" aria-hidden="true" />}
                        >
                          {row.finalStatus}
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-4 font-bold whitespace-nowrap text-[#0F172A]">
                      {row.rank ? `#${row.rank}` : '—'}
                    </td>
                    <td className="max-w-xs px-4 py-4">
                      <DisqualificationReasons
                        reasons={row.reasons}
                        isDisqualified={row.finalStatus === 'Disqualified'}
                      />
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedId(isExpanded ? null : row.quotationId)
                        }
                        rightIcon={
                          isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )
                        }
                      >
                        {isExpanded ? 'Hide' : 'Breakdown'}
                      </Button>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr>
                      <td colSpan={12} className="bg-white px-5 py-4">
                        <EvaluationResultDetails row={row} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
