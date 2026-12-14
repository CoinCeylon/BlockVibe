import { Award } from 'lucide-react'
import type { SupplierEvaluationRow } from '../../../types/evaluation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface SupplierRankingProps {
  rows: SupplierEvaluationRow[]
  hasTie: boolean
  tieResolutionNote?: string | null
}

export function SupplierRanking({
  rows,
  hasTie,
  tieResolutionNote,
}: SupplierRankingProps) {
  const qualified = rows.filter((r) => r.finalStatus === 'Qualified')

  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Eligible Bid Ranking (Lowest Price)</CardTitle>
        <CardDescription>
          Ranked strictly in ascending order of total price; equal prices resolve by earliest accepted submission sequence (provisional policy draft-1)
        </CardDescription>
      </CardHeader>

      {tieResolutionNote && (
        <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
          {tieResolutionNote}
        </div>
      )}

      {hasTie && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          Price tie detected among top eligible quotations without distinct accepted submission_sequence values. Manual procurement resolution is required before selection.
        </div>
      )}

      {qualified.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No eligible bids — no winner selected"
          description="Zero bids satisfied all mandatory requirements and verification checks. Per evaluation policy, no supplier is selected when no eligible bids exist."
        />
      ) : (
        <ol className="space-y-2.5">
          {qualified.map((row) => (
            <li
              key={row.quotationId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] font-mono text-xs font-bold text-[#10B981]">
                  #{row.rank}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {row.supplierName}
                  </p>
                  <p className="font-mono text-[11px] text-[#64748B]">
                    {row.quotationReference} · {row.submissionReference}
                    {typeof row.submissionSequence === 'number'
                      ? ` · Seq #${row.submissionSequence}`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-[#059669]">
                  {formatLkr(row.quotedAmountLkr)}
                </span>
                {row.rank === 1 && !hasTie && (
                  <Badge variant="emerald" size="sm">
                    Recommended Winner
                  </Badge>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
