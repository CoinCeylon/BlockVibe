import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Edit3,
  FileSpreadsheet,
  FolderKanban,
  Scale,
  Send,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QuotationTable } from '../../components/buyer/quotations/QuotationTable'
import { TenderActivityLog } from '../../components/buyer/tenders/TenderActivityLog'
import { TenderClosureCard } from '../../components/buyer/tenders/TenderClosureCard'
import { TenderOverview } from '../../components/buyer/tenders/TenderOverview'
import { TenderProgressTimeline } from '../../components/buyer/tenders/TenderProgressTimeline'
import { TenderPublicationStatusCard } from '../../components/buyer/tenders/TenderPublicationStatusCard'
import { TenderRequirements } from '../../components/buyer/tenders/TenderRequirements'
import { TenderStatusBadge } from '../../components/buyer/tenders/TenderStatusBadge'
import { DashboardLayout } from '../../components/layout'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Spinner,
} from '../../components/ui'
import {
  getBuyerEditTenderRoute,
  getBuyerTenderComparisonRoute,
  getBuyerTenderEvaluationRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useTenderClosure } from '../../hooks/useTenderClosure'
import { useTenderDetails } from '../../hooks/useTenderDetails'
import { useTenderPublicationStatus } from '../../hooks/useTenderPublicationStatus'
import { tenderAdapter } from '../../services/adapters/tenderAdapter'
import { extractAuthErrorMessage } from '../../utils/authErrors'
import { cn } from '../../utils/cn'

type TenderDetailsTab =
  | 'overview'
  | 'requirements'
  | 'quotations'
  | 'evaluation'
  | 'activity'

const TABS: Array<{ id: TenderDetailsTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'requirements', label: 'Requirements' },
  { id: 'quotations', label: 'Quotations' },
  { id: 'evaluation', label: 'Evaluation' },
  { id: 'activity', label: 'Activity' },
]

export function TenderDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { activeOrganization } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const {
    tender,
    quotations,
    activities,
    isLoading,
    error,
    reload,
  } = useTenderDetails(id)
  const {
    publicationStatus,
    isLoading: publicationLoading,
    error: publicationError,
    isAvailableInCurrentMode: publicationEndpointEnabled,
    reload: reloadPublicationStatus,
  } = useTenderPublicationStatus(id)
  const {
    summary: closureSummary,
    isLoadingStatus: closureLoading,
    statusError: closureStatusError,
    isProcessing: isClosingDemo,
    actionError: closureActionError,
    closeNotice: closureNotice,
    reloadStatus: reloadClosureStatus,
    closeTender,
    resetDemoClosure,
  } = useTenderClosure(tender, {
    quotations,
    publicationStatus,
    onClosureChanged: reload,
  })

  const [activeTab, setActiveTab] = useState<TenderDetailsTab>('overview')
  const [isPublishing, setIsPublishing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState(
    'Procurement requirements changed.',
  )
  const [cancelReasonError, setCancelReasonError] = useState<string | null>(
    null,
  )
  const [isCancelling, setIsCancelling] = useState(false)

  const handlePublish = async () => {
    if (!tender || isIntegrationMode) return
    setActionError(null)
    setIsPublishing(true)
    try {
      await tenderAdapter.publishDraftTender(tender.id)
      await reload()
    } catch (err) {
      setActionError(
        extractAuthErrorMessage(err, 'Unable to publish draft tender.'),
      )
    } finally {
      setIsPublishing(false)
    }
  }

  const handleConfirmCancel = async () => {
    if (!tender) return
    if (isIntegrationMode && cancelReason.trim().length < 3) {
      setCancelReasonError('Cancellation reason must be at least 3 characters.')
      return
    }
    setActionError(null)
    setIsCancelling(true)
    try {
      await tenderAdapter.cancelDraftTender(
        tender.id,
        tender.ruleVersion,
        cancelReason.trim(),
        activeOrganization?.organizationName,
      )
      setCancelModalOpen(false)
      await reload()
      if (publicationEndpointEnabled) {
        await reloadPublicationStatus()
      }
    } catch (err) {
      setActionError(
        extractAuthErrorMessage(err, 'Unable to cancel draft tender.'),
      )
      setCancelModalOpen(false)
    } finally {
      setIsCancelling(false)
    }
  }

  const isDraft = Boolean(tender && tender.status === 'Draft' && !tender.ruleCommitment)

  return (
    <DashboardLayout
      title={tender ? tender.title : 'Tender Details'}
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'My Tenders', href: ROUTES.BUYER_TENDERS },
        { label: tender?.reference ?? 'Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.BUYER_TENDERS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back
            </Button>
          </Link>
          {tender && tender.status !== 'Draft' && !isIntegrationMode && (
            <Link to={getBuyerTenderComparisonRoute(tender.id)}>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Scale className="h-4 w-4" aria-hidden="true" />}
              >
                Compare Quotations
              </Button>
            </Link>
          )}
          {isDraft && tender && (
            <>
              <Link to={getBuyerEditTenderRoute(tender.id)}>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Edit3 className="h-4 w-4" aria-hidden="true" />}
                >
                  Edit Draft
                </Button>
              </Link>
              <Button
                variant={isIntegrationMode ? 'outline' : 'primary'}
                size="sm"
                disabled={isIntegrationMode || isPublishing}
                isLoading={!isIntegrationMode && isPublishing}
                title={
                  isIntegrationMode
                    ? 'Publication and blockchain anchoring endpoints are pending backend integration.'
                    : undefined
                }
                onClick={() => void handlePublish()}
                leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
              >
                {isIntegrationMode ? 'Publish (Pending API)' : 'Publish Tender'}
              </Button>
              {isIntegrationMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isCancelling}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setCancelModalOpen(true)}
                  leftIcon={<Ban className="h-4 w-4" aria-hidden="true" />}
                >
                  Cancel Draft
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading tender details" />
            <p className="text-sm text-[#64748B]">Loading tender details...</p>
          </div>
        </Card>
      ) : !tender ? (
        <EmptyState
          icon={FolderKanban}
          title="Tender not found"
          description={
            error ||
            (isIntegrationMode
              ? 'The requested tender does not exist or is not accessible to your active organization.'
              : 'The requested tender reference could not be located in the demonstration store.')
          }
          action={
            <Link to={ROUTES.BUYER_TENDERS}>
              <Button variant="primary" size="sm">
                Return to My Tenders
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {actionError && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Header summary bar */}
          <Card variant="default" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-sm font-bold text-[#059669]">
                    {tender.reference}
                  </span>
                  <TenderStatusBadge status={tender.status} />
                  <Badge variant="neutral" size="sm">
                    {tender.category}
                  </Badge>
                  {typeof tender.ruleVersion === 'number' && (
                    <Badge variant="blue" size="sm">
                      Revision v{tender.ruleVersion}
                    </Badge>
                  )}
                </div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  {tender.title}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {tender.organizationName} · {tender.department}
                </p>
                {isIntegrationMode && (
                  <p className="font-mono text-[11px] text-[#64748B]">
                    UUID: {tender.id} · Rule Commitment:{' '}
                    {tender.ruleCommitment ?? 'Uncommitted (Null)'} · Frozen Bid Set:{' '}
                    {tender.frozenBidSet ?? 'Null'}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Quotations Recorded
                </p>
                <p className="text-lg font-bold text-[#0F172A]">
                  {isIntegrationMode
                    ? 'Pending API'
                    : quotations.length || (tender.quotationCount ?? 0)}
                </p>
              </div>
            </div>
          </Card>

          <TenderProgressTimeline progress={tender.progress} />

          {isIntegrationMode && publicationEndpointEnabled && (
            <TenderPublicationStatusCard
              status={publicationStatus}
              isLoading={publicationLoading}
              error={publicationError}
              onRefresh={() => void reloadPublicationStatus()}
            />
          )}

          {tender.status !== 'Draft' &&
            tender.status !== 'Cancelled' &&
            closureSummary && (
              <TenderClosureCard
                tender={tender}
                summary={closureSummary}
                isIntegrationMode={isIntegrationMode}
                isLoadingStatus={closureLoading}
                statusError={closureStatusError}
                isProcessing={isClosingDemo}
                actionError={closureActionError}
                closeNotice={closureNotice}
                onRefreshStatus={() => void reloadClosureStatus()}
                onCloseDemo={(outcome) => void closeTender(outcome)}
                onResetDemo={() => void resetDemoClosure()}
              />
            )}

          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Tender details sections"
            className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3"
          >
            {TABS.map((tab) => {
              const isSelected = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
                    isSelected
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]',
                  )}
                >
                  {tab.label}
                  {tab.id === 'quotations' &&
                    !isIntegrationMode &&
                    ` (${quotations.length})`}
                </button>
              )
            })}
          </div>

          {activeTab === 'overview' && <TenderOverview tender={tender} />}
          {activeTab === 'requirements' && (
            <TenderRequirements tender={tender} />
          )}
          {activeTab === 'quotations' && (
            <div className="space-y-4">
              {isIntegrationMode ? (
                <EmptyState
                  icon={FileSpreadsheet}
                  title="Quotations API Pending Integration"
                  description="Quotation submission and confidential bid listing endpoints are not yet implemented in Stage 2."
                />
              ) : quotations.length === 0 ? (
                <EmptyState
                  icon={FileSpreadsheet}
                  title="No quotation submissions yet"
                  description="Anonymous supplier submission records for this tender will appear here once submitted."
                />
              ) : (
                <QuotationTable quotations={quotations} />
              )}
            </div>
          )}
          {activeTab === 'evaluation' && (
            <EmptyState
              icon={Scale}
              title={`Evaluation Rule: ${tender.evaluationCriteria.primaryMethod}`}
              description={
                isIntegrationMode
                  ? 'Evaluation method is set to lowest_price_eligible in the Tender API. Tender closure, AI analysis, Midnight ZK verification, and evaluation endpoints remain pending backend integration.'
                  : closureSummary && !closureSummary.canEvaluate
                    ? (closureSummary.evaluationBlockReason ??
                      'Complete tender closure after the submission deadline before running evaluation.')
                    : 'Tender closure is complete. Open deterministic Lowest Qualified Price evaluation, quotation comparison, and document analysis.'
              }
              action={
                isIntegrationMode ? undefined : (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {closureSummary?.canEvaluate ? (
                      <Link to={getBuyerTenderEvaluationRoute(tender.id)}>
                        <Button variant="primary" size="sm">
                          Open Tender Evaluation
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled
                        title={closureSummary?.evaluationBlockReason ?? undefined}
                      >
                        Evaluation Locked Until Closure
                      </Button>
                    )}
                    {closureSummary?.canEvaluate && (
                      <Link to={getBuyerTenderComparisonRoute(tender.id)}>
                        <Button variant="secondary" size="sm">
                          Open Quotation Comparison
                        </Button>
                      </Link>
                    )}
                    <Link to={ROUTES.BUYER_ANALYSIS}>
                      <Button variant="outline" size="sm">
                        Open AI Document Analysis
                      </Button>
                    </Link>
                  </div>
                )
              }
            />
          )}
          {activeTab === 'activity' &&
            (isIntegrationMode ? (
              <EmptyState
                icon={FolderKanban}
                title="Tender Audit Activity Feed Pending API"
                description="Backend transactional audit events are recorded on create/update/cancel, while the audit query endpoint awaits backend integration."
              />
            ) : (
              <TenderActivityLog activities={activities} />
            ))}
        </div>
      )}

      <Modal
        isOpen={cancelModalOpen}
        onClose={() => {
          setCancelModalOpen(false)
          setCancelReasonError(null)
        }}
        title="Cancel Draft Tender"
        description="Cancelling marks this uncommitted draft as cancelled while retaining history."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCancelModalOpen(false)
                setCancelReasonError(null)
              }}
            >
              Keep Draft
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isCancelling}
              onClick={() => void handleConfirmCancel()}
            >
              Confirm Cancel Draft
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-[#64748B]">
            Cancel draft{' '}
            <span className="font-semibold text-[#0F172A]">
              {tender?.reference} — {tender?.title}
            </span>{' '}
            at revision{' '}
            <span className="font-mono font-semibold">
              v{tender?.ruleVersion ?? 1}
            </span>
            ?
          </p>
          <Input
            label="Cancellation Reason"
            value={cancelReason}
            onChange={(e) => {
              setCancelReason(e.target.value)
              setCancelReasonError(null)
            }}
            error={cancelReasonError ?? undefined}
            placeholder="e.g. Procurement requirements changed."
            required
          />
        </div>
      </Modal>
    </DashboardLayout>
  )
}
