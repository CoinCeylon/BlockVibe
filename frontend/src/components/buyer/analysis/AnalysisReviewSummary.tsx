import { CheckCircle2, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import type { DocumentAnalysisRecord } from '../../../types/analysis'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Textarea } from '../../ui'

export interface AnalysisReviewSummaryProps {
  analysis: DocumentAnalysisRecord
  reviewerName: string
  isBusy: boolean
  onCompleteReview: (reviewerName: string, notes: string) => Promise<void>
}

export function AnalysisReviewSummary({
  analysis,
  reviewerName,
  isBusy,
  onCompleteReview,
}: AnalysisReviewSummaryProps) {
  const [notes, setNotes] = useState(analysis.reviewerNotes)

  const confirmedOrCorrected = analysis.extractedFields.filter(
    (f) => f.reviewStatus !== 'Unreviewed',
  ).length
  const openFindings = analysis.findings.filter(
    (f) => f.severity !== 'Information' && f.resolutionStatus === 'Open',
  ).length

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardHeader className="mb-0">
          <CardTitle>Human Review Sign-Off</CardTitle>
        </CardHeader>
        <Badge
          variant={analysis.status === 'Review Completed' ? 'emerald' : 'amber'}
          size="md"
        >
          {analysis.status === 'Review Completed'
            ? 'Review Completed'
            : 'Pending Human Sign-Off'}
        </Badge>
      </div>

      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-[#2563EB]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Human document review confirms extracted quotation fields only. It
          does not replace Midnight zero-knowledge supplier eligibility
          verification.
        </span>
      </div>

      <div className="mb-4 grid gap-3 text-xs sm:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[#64748B]">Fields Reviewed</p>
          <p className="mt-0.5 text-base font-bold text-[#0F172A]">
            {confirmedOrCorrected} / {analysis.extractedFields.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[#64748B]">Open Findings</p>
          <p className="mt-0.5 text-base font-bold text-[#0F172A]">
            {openFindings}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[#64748B]">Original Supplier Record</p>
          <p className="mt-0.5 text-xs font-semibold text-[#059669]">
            Preserved Unmodified
          </p>
        </div>
      </div>

      <Textarea
        label="Reviewer Notes"
        rows={3}
        placeholder="Document observations, verification checks or follow-up notes..."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />

      {analysis.reviewCompletedAt && (
        <p className="mt-2 text-xs text-[#64748B]">
          Completed by <strong>{analysis.reviewedBy}</strong> on{' '}
          {formatDateTime(analysis.reviewCompletedAt)}
        </p>
      )}

      <div className="mt-4 flex justify-end">
        <Button
          type="button"
          variant="primary"
          size="md"
          isLoading={isBusy}
          disabled={analysis.extractedFields.length === 0}
          onClick={() => void onCompleteReview(reviewerName, notes)}
          leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
        >
          {analysis.status === 'Review Completed'
            ? 'Update Review Notes'
            : 'Mark Document Review Completed'}
        </Button>
      </div>
    </Card>
  )
}
