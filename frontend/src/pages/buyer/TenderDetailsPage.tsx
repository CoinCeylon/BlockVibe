import {
  ArrowLeft,
  Edit3,
  FileSpreadsheet,
  FolderKanban,
  Scale,
  Send,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QuotationTable } from '../../components/buyer/quotations/QuotationTable'
import { TenderActivityLog } from '../../components/buyer/tenders/TenderActivityLog'
import { TenderOverview } from '../../components/buyer/tenders/TenderOverview'
import { TenderProgressTimeline } from '../../components/buyer/tenders/TenderProgressTimeline'
import { TenderRequirements } from '../../components/buyer/tenders/TenderRequirements'
import { TenderStatusBadge } from '../../components/buyer/tenders/TenderStatusBadge'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import {
  getBuyerEditTenderRoute,
  getBuyerTenderComparisonRoute,
  getBuyerTenderEvaluationRoute,
  ROUTES,
} from '../../constants/routes'
import { getQuotationsByTenderId } from '../../services/quotationService'
import {
  getProcurementActivities,
  getTenderById,
  publishTender,
} from '../../services/tenderService'
import type { ProcurementActivityItem } from '../../types/procurement'
import type { QuotationRecord } from '../../types/quotation'
import type { Tender } from '../../types/tender'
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
  const [tender, setTender] = useState<Tender | null>(null)
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [activities, setActivities] = useState<ProcurementActivityItem[]>([])
  const [activeTab, setActiveTab] = useState<TenderDetailsTab>('overview')
  const [isLoading, setIsLoading] = useState(Boolean(id))
  const [isPublishing, setIsPublishing] = useState(false)

  const loadDetails = useCallback(async () => {
    if (!id) {
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    try {
      const [foundTender, tenderQuotes, allActivities] = await Promise.all([
        getTenderById(id),
        getQuotationsByTenderId(id),
        getProcurementActivities(),
      ])
      setTender(foundTender)
      setQuotations(tenderQuotes)
      setActivities(allActivities.filter((a) => a.tenderId === id))
    } finally {
      setIsLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (!id) {
      return
    }
    let active = true
    Promise.all([
      getTenderById(id),
      getQuotationsByTenderId(id),
      getProcurementActivities(),
    ])
      .then(([foundTender, tenderQuotes, allActivities]) => {
        if (!active) return
        setTender(foundTender)
        setQuotations(tenderQuotes)
        setActivities(allActivities.filter((a) => a.tenderId === id))
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [id])

  const handlePublish = async () => {
    if (!tender) return
    setIsPublishing(true)
    try {
      await publishTender(tender.id)
      await loadDetails()
    } finally {
      setIsPublishing(false)
    }
  }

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
          {tender && tender.status !== 'Draft' && (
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
          {tender?.status === 'Draft' && (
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
                variant="primary"
                size="sm"
                isLoading={isPublishing}
                onClick={() => void handlePublish()}
                leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
              >
                Publish Tender
              </Button>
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
          description="The requested tender reference could not be located in the demonstration store."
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
                </div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  {tender.title}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {tender.organizationName} · {tender.department}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Quotations Recorded
                </p>
                <p className="text-lg font-bold text-[#0F172A]">
                  {quotations.length || tender.quotationCount}
                </p>
              </div>
            </div>
          </Card>

          <TenderProgressTimeline progress={tender.progress} />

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
                  {tab.id === 'quotations' && ` (${quotations.length})`}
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
              {quotations.length === 0 ? (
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
              description="Simulated AI document intelligence and post-deadline quotation comparison are available now in Phase 6. Midnight ZK eligibility verification and final deterministic award execution arrive in subsequent phases."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <Link to={getBuyerTenderEvaluationRoute(tender.id)}>
                    <Button variant="primary" size="sm">
                      Open Tender Evaluation
                    </Button>
                  </Link>
                  <Link to={getBuyerTenderComparisonRoute(tender.id)}>
                    <Button variant="secondary" size="sm">
                      Open Quotation Comparison
                    </Button>
                  </Link>
                  <Link to={ROUTES.BUYER_ANALYSIS}>
                    <Button variant="outline" size="sm">
                      Open AI Document Analysis
                    </Button>
                  </Link>
                </div>
              }
            />
          )}
          {activeTab === 'activity' && (
            <TenderActivityLog activities={activities} />
          )}
        </div>
      )}
    </DashboardLayout>
  )
}
