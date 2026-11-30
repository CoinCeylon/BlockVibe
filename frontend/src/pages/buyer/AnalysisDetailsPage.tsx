import {
  AlertCircle,
  ArrowLeft,
  FileSearch,
  Lock,
  Play,
  RefreshCw,
  Scale,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { AnalysisProgress } from '../../components/buyer/analysis/AnalysisProgress'
import { AnalysisReviewSummary } from '../../components/buyer/analysis/AnalysisReviewSummary'
import { AnalysisStatusBadge } from '../../components/buyer/analysis/AnalysisStatusBadge'
import { DocumentFindingsPanel } from '../../components/buyer/analysis/DocumentFindingsPanel'
import { DocumentViewer } from '../../components/buyer/analysis/DocumentViewer'
import { ExtractedFieldsPanel } from '../../components/buyer/analysis/ExtractedFieldsPanel'
import { SpecificationMatchTable } from '../../components/buyer/analysis/SpecificationMatchTable'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import {
  getBuyerTenderComparisonRoute,
  ROUTES,
} from '../../constants/routes'
import { useAnalysisReview } from '../../hooks/useAnalysisReview'
import { useAuth } from '../../hooks/useAuth'

export function AnalysisDetailsPage() {
  const { quotationId } = useParams<{ quotationId: string }>()
  const { user } = useAuth()
  const {
    analysis,
    quotation,
    tender,
    isLoading,
    isMutating,
    error,
    runAnalysis,
    updateField,
    updateFindingStatus,
    completeHumanReview,
    simulateDeadlineClose,
  } = useAnalysisReview(quotationId)

  const isPreDeadline = Boolean(
    quotation?.isSealedPreDeadline || tender?.status === 'Open',
  )

  return (
    <DashboardLayout
      title={
        analysis
          ? isPreDeadline
            ? `Sealed Submission · ${analysis.submissionReference}`
            : `Document Review · ${analysis.quotationReference}`
          : 'Document Analysis Details'
      }
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'AI Document Analysis', href: ROUTES.BUYER_ANALYSIS },
        {
          label: isPreDeadline
            ? analysis?.submissionReference ?? 'Sealed'
            : analysis?.quotationReference ?? 'Details',
        },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.BUYER_ANALYSIS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Analysis
            </Button>
          </Link>
          {tender && (
            <Link to={getBuyerTenderComparisonRoute(tender.id)}>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Scale className="h-4 w-4" aria-hidden="true" />}
              >
                Compare Tender Bids
              </Button>
            </Link>
          )}
        </div>
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading analysis details" />
            <p className="text-sm text-[#64748B]">
              Loading document analysis and extracted fields...
            </p>
          </div>
        </Card>
      ) : !analysis || !quotation || !tender ? (
        <EmptyState
          icon={FileSearch}
          title="Analysis record not found"
          description="The requested quotation analysis record was not found in the demonstration store."
          action={
            <Link to={ROUTES.BUYER_ANALYSIS}>
              <Button variant="primary" size="sm">
                Return to AI Document Analysis
              </Button>
            </Link>
          }
        />
      ) : isPreDeadline ? (
        <Card variant="dark" padding="lg">
          <div className="flex flex-col items-center py-6 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-[#10B981]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <Badge variant="darkSurface" size="md">
              Pre-Deadline Confidentiality Lock
            </Badge>
            <h2 className="mt-3 text-xl font-bold text-white">
              Submission {analysis.submissionReference} Is Sealed Until{' '}
              {tender.reference} Closes
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
              Document preview, AI field extraction and supplier identity remain
              withheld before the submission deadline. In production, backend
              access controls and Midnight privacy rules enforce this boundary.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                variant="primary"
                size="md"
                isLoading={isMutating}
                onClick={() => void simulateDeadlineClose()}
              >
                Demo: Simulate Deadline Close for {tender.reference}
              </Button>
              <Link to={ROUTES.BUYER_ANALYSIS}>
                <Button variant="outlineLight" size="md">
                  Return to AI Analysis Table
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Header status & demo analysis controls */}
          <Card variant="default" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#059669]">
                    {analysis.quotationReference}
                  </span>
                  <AnalysisStatusBadge status={analysis.status} />
                  <Badge variant="amber" size="sm">
                    Simulated AI Review
                  </Badge>
                </div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  {quotation.supplierInfo.organizationName} — {tender.title}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Tender {tender.reference} · Submission Ref{' '}
                  {analysis.submissionReference}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {analysis.status === 'Failed' ? (
                  <Button
                    variant="danger"
                    size="sm"
                    isLoading={isMutating}
                    onClick={() => void runAnalysis(false)}
                    leftIcon={
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                  >
                    Retry Failed Analysis
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={isMutating}
                    onClick={() => void runAnalysis(false)}
                    leftIcon={<Play className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    {analysis.status === 'Not Analyzed'
                      ? 'Run Demo Analysis'
                      : 'Re-Run Demo Analysis'}
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={isMutating}
                  onClick={() => void runAnalysis(true)}
                >
                  Simulate Failure State
                </Button>
              </div>
            </div>
          </Card>

          <AnalysisProgress
            stages={analysis.processingStages}
            status={analysis.status}
            errorMessage={analysis.errorMessage}
          />

          {/* Split-Screen Document Viewer + Extracted Information */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <DocumentViewer analysis={analysis} quotation={quotation} />
            </div>
            <div className="lg:col-span-6">
              <ExtractedFieldsPanel
                fields={analysis.extractedFields}
                isBusy={isMutating}
                onUpdateField={updateField}
              />
            </div>
          </div>

          <SpecificationMatchTable matches={analysis.requirementMatches} />

          <DocumentFindingsPanel
            findings={analysis.findings}
            isBusy={isMutating}
            onUpdateFindingStatus={updateFindingStatus}
          />

          <AnalysisReviewSummary
            analysis={analysis}
            reviewerName={user?.fullName ?? 'Buyer Procurement Officer'}
            isBusy={isMutating}
            onCompleteReview={completeHumanReview}
          />
        </div>
      )}
    </DashboardLayout>
  )
}
