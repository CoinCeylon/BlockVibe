import { AlertCircle } from 'lucide-react'
import { BuyerQuickActions } from '../../components/buyer/dashboard/BuyerQuickActions'
import { BuyerWelcome } from '../../components/buyer/dashboard/BuyerWelcome'
import { ProcurementStats } from '../../components/buyer/dashboard/ProcurementStats'
import { QuotationTrendChart } from '../../components/buyer/dashboard/QuotationTrendChart'
import { RecentActivity } from '../../components/buyer/dashboard/RecentActivity'
import { RecentTendersTable } from '../../components/buyer/dashboard/RecentTendersTable'
import { TenderActivityChart } from '../../components/buyer/dashboard/TenderActivityChart'
import { TenderStatusChart } from '../../components/buyer/dashboard/TenderStatusChart'
import { DashboardLayout } from '../../components/layout'
import { Card, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useQuotations } from '../../hooks/useQuotations'
import { useTenders } from '../../hooks/useTenders'
import {
  buildMonthlyActivityData,
  buildQuotationTrendData,
  buildStatusDistributionData,
  computeBuyerDashboardMetrics,
} from '../../utils/tenderFormatters'

export function BuyerDashboardPage() {
  const {
    tenders,
    activities,
    isLoading: tendersLoading,
    error: tendersError,
  } = useTenders()
  const {
    quotations,
    isLoading: quotationsLoading,
    error: quotationsError,
    quotationsPendingIntegration,
  } = useQuotations()

  const isLoading = tendersLoading || quotationsLoading
  const error = tendersError ?? quotationsError

  const metrics = computeBuyerDashboardMetrics(tenders, quotations)
  const monthlyActivity = buildMonthlyActivityData(tenders)
  const statusDistribution = buildStatusDistributionData(tenders)
  const quotationTrends = buildQuotationTrendData(quotations)

  return (
    <DashboardLayout
      title="Buyer Dashboard"
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Dashboard' },
      ]}
    >
      <div className="space-y-6">
        <BuyerWelcome />

        {quotationsPendingIntegration && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <span className="font-semibold">Stage 2 Integration Active:</span>{' '}
            Tenders are loaded via the real Tender Management API (`GET /tenders`). Publication, quotations, AI analysis, Midnight verification, delivery, and Cardano escrow await backend integration.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <Card variant="default" padding="lg">
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Spinner size="lg" label="Loading procurement overview" />
              <p className="text-sm font-medium text-[#64748B]">
                Loading procurement metrics and tender records...
              </p>
            </div>
          </Card>
        ) : (
          <>
            <ProcurementStats
              metrics={metrics}
              quotationsUnavailable={quotationsPendingIntegration}
            />

            <div className="grid gap-6 lg:grid-cols-3">
              <TenderActivityChart data={monthlyActivity} />
              <TenderStatusChart data={statusDistribution} />
              <QuotationTrendChart data={quotationTrends} />
            </div>

            <RecentTendersTable tenders={tenders} />

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <RecentActivity activities={activities} />
              </div>
              <div className="lg:col-span-5">
                <BuyerQuickActions />
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
