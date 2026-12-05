import {
  AlertCircle,
  ArrowLeft,
  Award,
  FolderKanban,
  Lock,
  Scale,
  ShieldAlert,
} from 'lucide-react'
import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ComparisonFilters } from '../../components/buyer/comparison/ComparisonFilters'
import { DeliveryComparison } from '../../components/buyer/comparison/DeliveryComparison'
import { PriceComparisonChart } from '../../components/buyer/comparison/PriceComparisonChart'
import { QuotationComparisonTable } from '../../components/buyer/comparison/QuotationComparisonTable'
import { RequirementMatchSummary } from '../../components/buyer/comparison/RequirementMatchSummary'
import { WarrantyComparison } from '../../components/buyer/comparison/WarrantyComparison'
import { TenderStatusBadge } from '../../components/buyer/tenders/TenderStatusBadge'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import { getBuyerTenderDetailsRoute, ROUTES } from '../../constants/routes'
import { useQuotationComparison } from '../../hooks/useQuotationComparison'
import { exportComparisonCsv } from '../../utils/quotationComparison'
import { formatLkr } from '../../utils/tenderFormatters'

export function QuotationComparisonPage() {
  const { id } = useParams<{ id: string }>()
  const {
    comparison,
    selectedQuotationIds,
    setSelectedQuotationIds,
    toggleQuotationSelection,
    isLoading,
    isMutating,
    error,
    simulateDeadlineClose,
  } = useQuotationComparison(id)

  const visibleRows = useMemo(() => {
    if (!comparison) return []
    if (selectedQuotationIds.length === 0) return comparison.rows
    return comparison.rows.filter((row) =>
      selectedQuotationIds.includes(row.quotationId),
    )
  }, [comparison, selectedQuotationIds])

  const lowestQualifiedRow = useMemo(
    () =>
      comparison?.rows.find((row) => row.isLowestQualifiedPreliminaryPrice) ??
      null,
    [comparison],
  )

  return (
    <DashboardLayout
      title={
        comparison
          ? `Quotation Comparison · ${comparison.tender.reference}`
          : 'Quotation Comparison'
      }
      subtitle="Compare post-deadline supplier quotations against numerical and technical tender criteria."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'AI Document Analysis', href: ROUTES.BUYER_ANALYSIS },
        { label: comparison?.tender.reference ?? 'Comparison' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.BUYER_ANALYSIS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              AI Analysis
            </Button>
          </Link>
          {comparison && (
            <Link to={getBuyerTenderDetailsRoute(comparison.tender.id)}>
              <Button variant="secondary" size="sm">
                View Tender Details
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
            <Spinner size="lg" label="Building quotation comparison" />
            <p className="text-sm text-[#64748B]">
              Comparing tender requirements and reviewed quotation values...
            </p>
          </div>
        </Card>
      ) : !comparison ? (
        <EmptyState
          icon={FolderKanban}
          title="Tender not found"
          description="The requested tender could not be loaded for comparison."
          action={
            <Link to={ROUTES.BUYER_TENDERS}>
              <Button variant="primary" size="sm">
                Return to My Tenders
              </Button>
            </Link>
          }
        />
      ) : comparison.isPreDeadlineLocked ? (
        <Card variant="dark" padding="lg">
          <div className="flex flex-col items-center py-6 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-[#10B981]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <Badge variant="darkSurface" size="md">
              Post-Deadline Comparison Only
            </Badge>
            <h2 className="mt-3 text-xl font-bold text-white">
              Comparison Locked Until Submission Deadline Closes
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
              Tender{' '}
              <span className="font-mono font-semibold text-[#10B981]">
                {comparison.tender.reference}
              </span>{' '}
              ({comparison.tender.title}) is still open. Confidential prices and
              supplier identities remain sealed before deadline.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button
                variant="primary"
                size="md"
                isLoading={isMutating}
                onClick={() => void simulateDeadlineClose()}
              >
                Demo: Simulate Deadline Close to Compare Quotations
              </Button>
              <Link to={getBuyerTenderDetailsRoute(comparison.tender.id)}>
                <Button variant="outlineLight" size="md">
                  Back to Tender Details
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Tender Information Summary */}
          <Card variant="default" padding="md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#059669]">
                    {comparison.tender.reference}
                  </span>
                  <TenderStatusBadge status={comparison.tender.status} />
                  <Badge variant="blue" size="sm">
                    {comparison.tender.evaluationCriteria.primaryMethod}
                  </Badge>
                </div>
                <h2 className="mt-1.5 text-xl font-bold text-[#0F172A]">
                  {comparison.tender.title}
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Max Budget: {formatLkr(comparison.tender.maxBudget)} · Min
                  Warranty:{' '}
                  {comparison.tender.eligibilityRequirements.minimumWarrantyYears}{' '}
                  years · Max Delivery:{' '}
                  {comparison.tender.eligibilityRequirements.maxDeliveryDays}{' '}
                  days
                </p>
              </div>

              {lowestQualifiedRow && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[#059669]">
                    <Award className="h-4 w-4" aria-hidden="true" />
                    <span>Lowest Preliminary Qualified Price</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-[#0F172A]">
                    {lowestQualifiedRow.supplierName} —{' '}
                    {formatLkr(lowestQualifiedRow.totalPriceLkr)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    Preliminary numerical check only; awaiting Midnight ZK &amp;
                    final evaluation.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                No supplier is automatically awarded here. Final eligibility
                verification and award decisions occur in the subsequent
                Midnight verification and tender evaluation phases.
              </span>
            </div>
          </Card>

          {comparison.rows.length === 0 ? (
            <EmptyState
              icon={Scale}
              title="No active quotations to compare"
              description="No submitted quotations were recorded for this tender."
            />
          ) : (
            <>
              <ComparisonFilters
                allRows={comparison.rows}
                selectedIds={selectedQuotationIds}
                onToggleQuotation={toggleQuotationSelection}
                onResetSelection={() => setSelectedQuotationIds([])}
                onExportCsv={() =>
                  exportComparisonCsv({
                    ...comparison,
                    rows: visibleRows,
                  })
                }
              />

              <QuotationComparisonTable
                rows={visibleRows}
                maxBudget={comparison.tender.maxBudget}
                minWarrantyYears={
                  comparison.tender.eligibilityRequirements.minimumWarrantyYears
                }
                maxDeliveryDays={
                  comparison.tender.eligibilityRequirements.maxDeliveryDays
                }
              />

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <PriceComparisonChart
                    rows={visibleRows}
                    maxBudget={comparison.tender.maxBudget}
                  />
                </div>
                <div className="lg:col-span-3">
                  <WarrantyComparison
                    rows={visibleRows}
                    minWarrantyYears={
                      comparison.tender.eligibilityRequirements
                        .minimumWarrantyYears
                    }
                  />
                </div>
                <div className="lg:col-span-3">
                  <DeliveryComparison
                    rows={visibleRows}
                    maxDeliveryDays={
                      comparison.tender.eligibilityRequirements.maxDeliveryDays
                    }
                  />
                </div>
              </div>

              <RequirementMatchSummary rows={visibleRows} />
            </>
          )}
        </div>
      )}
    </DashboardLayout>
  )
}
